package com.bootcamp.backend.recurring.service;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.hibernate.Hibernate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.history.service.StatusHistoryService;
import com.bootcamp.backend.recurring.entity.RecurringShipment;
import com.bootcamp.backend.recurring.entity.RecurringShipmentException;
import com.bootcamp.backend.recurring.entity.RecurringShipmentRun;
import com.bootcamp.backend.recurring.repository.RecurringShipmentExceptionRepository;
import com.bootcamp.backend.recurring.repository.RecurringShipmentRepository;
import com.bootcamp.backend.recurring.repository.RecurringShipmentRunRepository;
import com.bootcamp.backend.report.service.SanctionService;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentCargoItem;
import com.bootcamp.backend.request.entity.ShipmentStop;
import com.bootcamp.backend.request.repository.ShipmentCargoItemRepository;
import com.bootcamp.backend.request.repository.ShipmentRepository;
import com.bootcamp.backend.request.repository.ShipmentStopRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * P5-2 규칙 하나 · 날짜 하나의 회차를 만드는 한 트랜잭션:
 * 규칙 행 잠금 → 만들지 판단(RecurringPlanner) → 회차 1행 + 요청 N행(같은 group_id, 순번 1..N) + 경유지 · 화물 항목 복사 + 상태 이력(SYSTEM).
 * 만들지 않으면 false (이미 있음 · 쉬는 날 · 요일 아님 · 원본 요청자가 쓸 수 없음 · 상차까지 1시간이 안 남음).
 * 규칙마다 따로 호출해야 한 규칙이 실패해도 다른 규칙은 만들어짐 (RecurringGenerationService)
 */
@Slf4j
@Service
@Transactional
@RequiredArgsConstructor
public class RecurringRunCreator {

	/** 상차 시각까지 최소 이 시간은 남아야 함 (shipments chk_shipment_pickup_lead 와 같은 규칙) */
	private static final long MIN_LEAD_HOURS = 1;

	private final RecurringShipmentRepository recurringRepository;
	private final RecurringShipmentRunRepository runRepository;
	private final RecurringShipmentExceptionRepository exceptionRepository;
	private final ShipmentRepository shipmentRepository;
	private final SanctionService sanctionService;
	private final ShipmentStopRepository stopRepository;
	private final ShipmentCargoItemRepository cargoItemRepository;
	private final StatusHistoryService statusHistoryService;
	private final RecurringOfferService offerService;

	public boolean create(Long recurringId, LocalDate serviceDate) {
		RecurringShipment rule = recurringRepository.findByIdForUpdate(recurringId).orElse(null);
		if (rule == null) {
			return false;
		}
		RecurringShipmentException exception = exceptionRepository
				.findByRecurring_RecurringIdAndServiceDate(recurringId, serviceDate).orElse(null);
		RecurringPlanner.Plan plan = RecurringPlanner.plan(rule, serviceDate, exception).orElse(null);
		if (plan == null || runRepository.existsByRecurring_RecurringIdAndServiceDate(recurringId, serviceDate)) {
			return false;
		}

		// 원본 요청자 확인: 계정이 이용 중이고 인증이 유지돼야 함 (회사 요청 = 회사 인증, 개인 요청 = 본인인증. 요청 등록과 같은 조건)
		// 안 맞으면 규칙은 그대로 두고 그 날짜만 건너뜀 → 다시 인증하면 다음 확인 때부터 이어서 만들어짐
		// 규칙이 들고 있는 원본은 지연 로딩 프록시 — Shipment.recurringCopy 가 필드를 직접 읽으므로 실제 객체로 풀어서 씀
		Shipment template = Hibernate.unproxy(rule.getTemplateShipment(), Shipment.class);
		if (sanctionService.activeSuspension(template.getSenderUser().getUserId()).isPresent()) {
			log.warn("정기 배송 {} {} 회차를 만들지 않음: 원본 요청자가 일시 정지 중", recurringId, serviceDate);
			return false;
		}
		if (!RecurringEligibility.canRequest(template)) {
			log.warn("정기 배송 {} {} 회차를 만들지 않음: 원본 요청자가 이용 중이 아니거나 인증이 풀림", recurringId, serviceDate);
			return false;
		}
		LocalDateTime pickupAt = serviceDate.atTime(plan.pickupTime());
		if (pickupAt.isBefore(LocalDateTime.now().plusHours(MIN_LEAD_HOURS))) {
			log.info("정기 배송 {} {} 회차를 만들지 않음: 상차까지 {}시간이 안 남음", recurringId, serviceDate, MIN_LEAD_HOURS);
			return false;
		}

		RecurringShipmentRun run = runRepository.save(
				RecurringShipmentRun.create(rule, serviceDate, plan.exception(), plan.pickupTime(), plan.vehicleCount()));
		Duration shift = Duration.between(template.getPickupAt(), pickupAt); // 원본의 하차 · 경유지 시각을 같은 간격으로
		List<ShipmentStop> sourceStops = stopRepository.findByShipment_ShipmentIdOrderBySeq(template.getShipmentId());
		List<ShipmentCargoItem> sourceItems = cargoItemRepository.findByShipmentId(template.getShipmentId());

		for (int slot = 1; slot <= plan.vehicleCount(); slot++) {
			Shipment shipment = shipmentRepository.save(Shipment.recurringCopy(template, run.getGroupId(),
					rule.getRecurringId(), run.getRecurringRunId(), slot, rule.getCreatedByUser(),
					rule.getExcludedCargoConfirmedAt(), rule.getExcludedCargoNoticeVersion(), pickupAt, shift));
			statusHistoryService.recordShipment(shipment, null, null, null); // 시스템이 만든 요청 (changed_by_type = SYSTEM)
			copyStopsAndItems(shipment, sourceStops, sourceItems, shift);
			if (slot == 1) {
				offerService.offerIfPreferred(rule, shipment); // P5-4: 우선 기사가 있으면 첫 번째 요청에만 제안 (나머지는 바로 공개)
			}
		}
		return true;
	}

	/** 경유지를 먼저 복사하고, 화물 항목은 복사된 경유지로 다시 이어 줌 */
	private void copyStopsAndItems(Shipment shipment, List<ShipmentStop> sourceStops, List<ShipmentCargoItem> sourceItems,
			Duration shift) {
		Map<Long, ShipmentStop> copied = new HashMap<>();
		for (ShipmentStop src : sourceStops) {
			copied.put(src.getStopId(), stopRepository.save(ShipmentStop.copyOf(shipment, src, shift)));
		}
		for (ShipmentCargoItem src : sourceItems) {
			ShipmentStop pickup = src.getPickupStop() == null ? null : copied.get(src.getPickupStop().getStopId());
			ShipmentStop delivery = src.getDeliveryStop() == null ? null : copied.get(src.getDeliveryStop().getStopId());
			cargoItemRepository.save(ShipmentCargoItem.copyOf(shipment, src, pickup, delivery));
		}
	}
}
