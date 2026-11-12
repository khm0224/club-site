package com.bootcamp.backend.recurring.service;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.assignment.service.AssignmentCreator;
import com.bootcamp.backend.assignment.service.EligibilityService;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.notification.entity.NotificationType;
import com.bootcamp.backend.notification.service.NotificationService;
import com.bootcamp.backend.recurring.dto.RecurringOfferResponse;
import com.bootcamp.backend.recurring.entity.RecurringOfferStatus;
import com.bootcamp.backend.recurring.entity.RecurringShipment;
import com.bootcamp.backend.recurring.entity.RecurringShipmentOffer;
import com.bootcamp.backend.recurring.repository.RecurringShipmentOfferRepository;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.request.repository.ShipmentRepository;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.entity.UserStatus;
import com.bootcamp.backend.user.repository.DriverRepository;
import com.bootcamp.backend.vehicle.entity.Vehicle;
import com.bootcamp.backend.vehicle.repository.VehicleRepository;

import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * P5-4 정기 운송 우선 기사 제안 (수정_단순 5-2).
 * 자동 생성(RecurringRunCreator)이 요청을 만들 때 규칙에 우선 기사가 있으면 <b>그 회차의 첫 번째 요청(순번 1)</b>에 제안 1건을 만들고
 * 기사에게 알림(RECURRING_OFFER)을 보냄. 나머지 순번은 바로 일반 목록에 공개.
 * 제안이 걸린 동안(PENDING · 기한 전)에는 그 요청이 일반 공개 목록에서 빠지고(ShipmentRepository.findOpenRepresentatives),
 * 지원 대상으로도 뽑히지 않음(ShipmentRepository.findOpenIdInGroup — 번호로 직접 불러도 제안 중인 행에는 지원이 안 감).
 * 수락은 P3 의 수락 조건 검사(EligibilityService)와 배차 생성 함수(AssignmentCreator, ACCEPTED)를 그대로 써서 배차를 만들고,
 * 같은 트랜잭션에서 제안을 ACCEPTED 로 닫음. 거절 · 기한 만료 → 제안이 닫히고 요청은 일반 목록에 공개.
 * 제안은 우선 기사가 실제로 수락할 수 있을 때(EligibilityService 통과)만 건다. 아니면 제안 없이 바로 공개.
 * 정한 값(2차_내용 10번 #9): 응답 기한 = 제안한 시각 + 24시간, 단 상차 1시간 전까지. 그 기한이 30분도 안 남으면 제안 없이 바로 공개.
 * 잠금 순서(P3 규칙과 같음): 요청 행(묶음이면 기준 행 → 대상 행) → 제안 → 기사 → 차량. 요청 취소(요청 → 제안)와 같은 순서라 서로 기다리다 멈추지 않음.
 */
@Slf4j
@Service
@Transactional
@RequiredArgsConstructor
public class RecurringOfferService {

	static final Duration RESPONSE_WINDOW = Duration.ofHours(24);
	static final Duration CLOSE_BEFORE_PICKUP = Duration.ofHours(1);
	static final Duration MIN_RESPONSE_TIME = Duration.ofMinutes(30);

	private final RecurringShipmentOfferRepository offerRepository;
	private final NotificationService notificationService;
	private final EligibilityService eligibilityService;
	private final AssignmentCreator assignmentCreator;
	private final ShipmentRepository shipmentRepository;
	private final DriverRepository driverRepository;
	private final VehicleRepository vehicleRepository;
	private final EntityManager entityManager;

	/** 자동 생성이 요청을 만든 직후 호출 (순번 1). 우선 기사가 없거나 쓸 수 없으면 아무것도 안 함 → 바로 공개 */
	public void offerIfPreferred(RecurringShipment rule, Shipment shipment) {
		Driver driver = rule.getPreferredDriver();
		if (driver == null) {
			return;
		}
		if (!driver.isApproved() || driver.getUser().getStatus() != UserStatus.ACTIVE) {
			log.info("정기 배송 {} 우선 기사를 쓸 수 없어 제안 없이 공개", rule.getRecurringId());
			return;
		}
		// 우선 기사가 실제로 수락할 수 있을 때만 제안 (못 하는데 제안을 걸면 다른 기사에게도 최대 24시간 숨겨짐).
		// P3-2 수락 조건 검사(운행 가능 · 면허 · 진행 중 3건 · 일정 충돌 · 차량 조건 · 리프트)를 그대로 씀. 읽기 전용이라 잠그지 않음
		if (!eligibilityService.evaluate(driver, shipment, null).eligible()) {
			log.info("정기 배송 {} 우선 기사가 이 요청을 수락할 수 없는 상태라 제안 없이 공개", rule.getRecurringId());
			return;
		}
		LocalDateTime now = LocalDateTime.now();
		LocalDateTime expiresAt = earlier(now.plus(RESPONSE_WINDOW), shipment.getPickupAt().minus(CLOSE_BEFORE_PICKUP));
		if (Duration.between(now, expiresAt).compareTo(MIN_RESPONSE_TIME) < 0) {
			log.info("정기 배송 {} 요청 {} 은 응답 시간이 모자라 제안 없이 공개", rule.getRecurringId(), shipment.getShipmentId());
			return;
		}
		offerRepository.save(RecurringShipmentOffer.create(shipment, driver, now, expiresAt));
		notificationService.send(driver.getUser().getUserId(), NotificationType.RECURRING_OFFER, "정기 운송 우선 제안",
				shipment.getPickupSido() + " " + shipment.getPickupSigungu() + " → " + shipment.getDeliverySido() + " "
						+ shipment.getDeliverySigungu() + " 운송(" + shipment.getPickupAt().toLocalDate() + " "
						+ shipment.getPickupAt().toLocalTime().withNano(0) + " 상차)을 먼저 제안드려요. "
						+ expiresAt.toLocalDate() + " " + expiresAt.toLocalTime().withSecond(0).withNano(0) + "까지 응답해 주세요.",
				shipment.getShipmentId());
	}

	/**
	 * 제안 수락 → 배차 확정(ACCEPTED), 한 트랜잭션.
	 * 요청(묶음이면 기준 행 먼저) → 제안 → 기사 → 차량 순서로 잠그고, 잠근 뒤 수락 조건을 다시 검사(EligibilityService.assertEligible).
	 * 통과하면 AssignmentCreator 로 배차 INSERT · 요청 ASSIGNED · 이력 2행, 제안을 ACCEPTED 로 닫음. 조건에 걸리면 아무것도 안 바뀌고 사유가 그대로 나감
	 */
	public Long accept(Long userId, Long offerId) {
		Long shipmentId = offerRepository.findShipmentIdById(offerId)
				.orElseThrow(() -> BusinessException.notFound("제안을 찾을 수 없습니다."));

		// 1. 요청 행 잠금 (묶음이면 기준 행 → 대상 행). 요청을 취소하는 쪽도 이 순서(요청 → 제안)
		UUID groupId = shipmentRepository.findGroupIdById(shipmentId);
		if (groupId != null) {
			shipmentRepository.findByIdForUpdate(shipmentRepository.findAnchorIdInGroup(groupId));
		}
		Shipment shipment = shipmentRepository.findByIdForUpdate(shipmentId)
				.orElseThrow(() -> BusinessException.notFound("요청을 찾을 수 없습니다."));

		// 2. 제안 잠금 + 내 제안 · 대기 중 · 기한 전 · 요청이 아직 배차 대기인지
		RecurringShipmentOffer offer = requireMyOpenOffer(userId, offerId);

		// 3. 기사 → 차량 잠금, 잠근 뒤 값으로 수락 조건 검사 (P3-5 직접 배차와 같은 순서)
		Driver driver = driverRepository.findByUserIdForUpdateTimeout(userId)
				.orElseThrow(() -> BusinessException.forbidden("기사 회원만 이용할 수 있습니다."));
		Vehicle picked = eligibilityService.assertEligible(driver, shipment, null);
		Vehicle vehicle = vehicleRepository.findByIdForUpdate(picked.getVehicleId())
				.orElseThrow(() -> BusinessException.badRequest("요청 조건에 맞는 승인된 운행 가능 차량이 없습니다."));
		entityManager.refresh(vehicle);
		eligibilityService.assertEligible(driver, shipment, vehicle.getVehicleId());

		// 4. 배차 확정(ACCEPTED) + 제안 닫기
		ShipmentAssignment assignment = assignmentCreator.create(shipment, driver, vehicle, null, userId,
				AssignmentStatus.ACCEPTED);
		offer.accept(assignment, withinDeadline(offer, LocalDateTime.now()));
		return assignment.getShipmentAssignmentId();
	}

	@Transactional(readOnly = true)
	public List<RecurringOfferResponse> myOffers(Long userId) {
		return offerRepository.findMyOpen(userId, LocalDateTime.now()).stream().map(RecurringOfferResponse::from).toList();
	}

	/**
	 * 제안 수락 · 거절 전 공통 확인: 내 제안이고 아직 대기 중이며 기한 전인지, 요청이 배차 대기인지. 제안을 잠그고 돌려줌.
	 * 수락은 이 앞에서 요청을 먼저 잠가야 함 (잠금 순서)
	 */
	public RecurringShipmentOffer requireMyOpenOffer(Long userId, Long offerId) {
		RecurringShipmentOffer offer = offerRepository.findByIdForUpdate(offerId)
				.orElseThrow(() -> BusinessException.notFound("제안을 찾을 수 없습니다."));
		if (!offer.getDriver().getUser().getUserId().equals(userId)) {
			throw BusinessException.forbidden("내게 온 제안만 응답할 수 있습니다.");
		}
		if (!offer.isPending()) {
			throw BusinessException.conflict("이미 처리된 제안입니다.");
		}
		if (offer.isExpiredAt(LocalDateTime.now())) {
			throw BusinessException.conflict("응답 기한이 지난 제안입니다.");
		}
		if (offer.getShipment().getStatus() != ShipmentStatus.REQUESTED) {
			throw BusinessException.conflict("취소되었거나 이미 처리된 요청입니다.");
		}
		return offer;
	}

	/**
	 * 요청이 취소되거나 다른 경로로 배차되면(화주 취소 · 날짜 예외로 그날 취소 · 회사 직접 배차) 걸려 있던 제안을 CANCELLED 로 닫음.
	 * 안 닫으면 기사의 제안 목록에 취소된 요청이 남고 수락하면 엉뚱한 안내가 나감. 제안이 없으면 아무것도 안 함. 부르는 쪽 트랜잭션에 함께 들어감
	 */
	public void cancelPendingFor(Long shipmentId) {
		offerRepository.findPendingByShipmentId(shipmentId).ifPresent(o -> o.cancel(LocalDateTime.now()));
	}

	/** 거절: 제안이 닫히고 요청은 일반 목록에 공개됨 */
	public void reject(Long userId, Long offerId) {
		RecurringShipmentOffer offer = requireMyOpenOffer(userId, offerId);
		offer.reject(withinDeadline(offer, LocalDateTime.now()));
	}

	/** 기한이 지났는데 아직 PENDING 인 제안을 EXPIRED 로 닫음 (새벽 · 주기 스케줄러). 닫힌 건수를 돌려줌 */
	public int expireDue() {
		LocalDateTime now = LocalDateTime.now();
		List<RecurringShipmentOffer> due = offerRepository
				.findByStatusAndExpiresAtLessThanEqual(RecurringOfferStatus.PENDING, now);
		due.forEach(o -> o.expire(now));
		if (!due.isEmpty()) {
			log.info("정기 운송 제안 {}건 기한 만료", due.size());
		}
		return due.size();
	}

	/** 응답 시각이 기한을 넘지 않게 (확인 직후 경계를 지나는 경우 대비) */
	private static LocalDateTime withinDeadline(RecurringShipmentOffer offer, LocalDateTime now) {
		return now.isAfter(offer.getExpiresAt()) ? offer.getExpiresAt() : now;
	}

	private static LocalDateTime earlier(LocalDateTime a, LocalDateTime b) {
		return a.isBefore(b) ? a : b;
	}
}
