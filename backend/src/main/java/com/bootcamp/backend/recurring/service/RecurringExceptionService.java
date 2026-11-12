package com.bootcamp.backend.recurring.service;

import java.time.LocalDate;
import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.history.service.StatusHistoryService;
import com.bootcamp.backend.recurring.dto.RecurringExceptionRequest;
import com.bootcamp.backend.recurring.dto.RecurringExceptionResponse;
import com.bootcamp.backend.recurring.entity.RecurringExceptionType;
import com.bootcamp.backend.recurring.entity.RecurringShipment;
import com.bootcamp.backend.recurring.entity.RecurringShipmentException;
import com.bootcamp.backend.recurring.entity.RecurringShipmentRun;
import com.bootcamp.backend.recurring.repository.RecurringShipmentExceptionRepository;
import com.bootcamp.backend.recurring.repository.RecurringShipmentRepository;
import com.bootcamp.backend.recurring.repository.RecurringShipmentRunRepository;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.request.repository.ShipmentRepository;
import com.bootcamp.backend.user.repository.UserRepository;

import lombok.RequiredArgsConstructor;

/**
 * P5-3 정기 배송 날짜 예외 (수정_단순 5-2): SKIP(쉬기) · EXTRA(추가 운행) · OVERRIDE(그날 시각 · 대수 변경).
 * 정한 값(2차_내용 10번 #10): 일시 중지(PAUSED) 규칙에도 정할 수 있고(다시 시작하면 반영), 종료(ENDED) 규칙은 못 정함.
 * 기간 밖 추가 운행(EXTRA)은 허용. 예외는 그 날짜가 아직 요청으로 만들어지기 전에 정하는 것이 기본이고,
 * 이미 만들어진 날은 쉬기(SKIP)만 가능 — 그날 요청을 한 트랜잭션에서 모두 취소 (하나라도 이미 배차가 시작됐으면 아무것도 안 바꾸고 409).
 */
@Service
@Transactional
@RequiredArgsConstructor
public class RecurringExceptionService {

	private static final int MAX_REASON_LENGTH = 500;

	private final RecurringShipmentRepository recurringRepository;
	private final RecurringShipmentExceptionRepository exceptionRepository;
	private final RecurringShipmentRunRepository runRepository;
	private final ShipmentRepository shipmentRepository;
	private final StatusHistoryService statusHistoryService;
	private final UserRepository userRepository;
	private final RecurringOfferService offerService;

	@Transactional(readOnly = true)
	public List<RecurringExceptionResponse> list(Long userId, Long recurringId) {
		RecurringShipment rule = recurringRepository.findById(recurringId)
				.orElseThrow(() -> BusinessException.notFound("정기 배송을 찾을 수 없습니다."));
		checkOwner(rule, userId, "조회할");
		return exceptionRepository.findByRecurring_RecurringIdOrderByServiceDate(recurringId).stream()
				.map(e -> RecurringExceptionResponse.from(e, isApplied(recurringId, e.getServiceDate()))).toList();
	}

	public RecurringExceptionResponse create(Long userId, Long recurringId, RecurringExceptionRequest req) {
		RecurringShipment rule = lockedRule(userId, recurringId, "예외를 정할");
		LocalDate today = LocalDate.now();
		LocalDate date = req.serviceDate();
		if (date.isBefore(today)) {
			throw BusinessException.badRequest("지난 날짜는 예외로 정할 수 없습니다.");
		}
		if (date.isAfter(today.plusDays(RecurringService.MAX_PERIOD_DAYS))) {
			throw BusinessException.badRequest("너무 먼 날짜입니다. 오늘부터 " + RecurringService.MAX_PERIOD_DAYS + "일 안에서 정해 주세요.");
		}
		String reason = cleanReason(req.reason());
		checkTypeFields(req);
		if (exceptionRepository.existsByRecurring_RecurringIdAndServiceDate(recurringId, date)) {
			throw BusinessException.conflict("그 날짜에는 이미 예외가 있습니다. 지운 뒤 다시 정해 주세요.");
		}

		boolean regularDay = !date.isBefore(rule.getStartDate()) && !date.isAfter(rule.getEndDate())
				&& RecurringDays.matches(rule.getRepeatDays(), date);
		if (req.exceptionType() == RecurringExceptionType.EXTRA && regularDay) {
			throw BusinessException.badRequest("이미 운행하는 날입니다. 시각이나 대수만 바꾸려면 '시각 · 대수 변경'을 쓰세요.");
		}
		if (req.exceptionType() != RecurringExceptionType.EXTRA && !regularDay) {
			throw BusinessException.badRequest("반복 요일이 아니거나 기간 밖인 날입니다. 그날 운행하려면 '추가 운행'을 쓰세요.");
		}

		// 이미 요청이 만들어진 날: 쉬기만 가능 (그날 요청을 모두 취소)
		RecurringShipmentRun run = runRepository.findByRecurring_RecurringIdAndServiceDate(recurringId, date).orElse(null);
		if (run != null) {
			if (req.exceptionType() != RecurringExceptionType.SKIP) {
				throw BusinessException.conflict("이미 요청이 만들어진 날입니다. 그날 요청을 취소하거나 '쉬기'로 정해 주세요.");
			}
			cancelRun(run, userId, reason);
		}

		RecurringShipmentException saved = exceptionRepository.save(RecurringShipmentException.create(rule, date,
				req.exceptionType(), req.pickupTime(), req.vehicleCount(), reason, userRepository.getReferenceById(userId)));
		return RecurringExceptionResponse.from(saved, run != null);
	}

	/** 아직 요청에 반영되지 않은 예외만 지울 수 있음 (그 날짜가 다시 규칙대로 돌아감) */
	public void delete(Long userId, Long recurringId, Long exceptionId) {
		lockedRule(userId, recurringId, "예외를 지울");
		RecurringShipmentException e = exceptionRepository.findByExceptionIdAndRecurring_RecurringId(exceptionId, recurringId)
				.orElseThrow(() -> BusinessException.notFound("예외를 찾을 수 없습니다."));
		if (isApplied(recurringId, e.getServiceDate())) {
			throw BusinessException.conflict("이미 요청에 반영된 예외라 지울 수 없습니다.");
		}
		exceptionRepository.delete(e);
	}

	// ===== 내부 =====

	/** 그날 요청들을 잠그고 모두 취소 (이력 기록). 하나라도 배차가 시작됐으면 예외를 던져 전체를 되돌림 */
	private void cancelRun(RecurringShipmentRun run, Long userId, String reason) {
		List<Shipment> shipments = shipmentRepository.findByRecurringRunIdForUpdate(run.getRecurringRunId());
		for (Shipment s : shipments) {
			if (s.getStatus() != ShipmentStatus.REQUESTED && s.getStatus() != ShipmentStatus.CANCELLED) {
				throw BusinessException.conflict("이미 배차가 시작된 요청이 있어 쉬는 날로 정할 수 없습니다. 배차를 먼저 취소해 주세요.");
			}
		}
		String why = reason == null ? "정기 배송 쉬는 날" : "정기 배송 쉬는 날 · " + reason;
		for (Shipment s : shipments) {
			if (s.getStatus() == ShipmentStatus.REQUESTED) {
				ShipmentStatus before = s.getStatus();
				s.cancelByRequester();
				statusHistoryService.recordShipment(s, before, userId, why);
				offerService.cancelPendingFor(s.getShipmentId()); // P5-4: 걸려 있던 우선 기사 제안도 같이 닫음
			}
		}
	}

	private boolean isApplied(Long recurringId, LocalDate date) {
		return runRepository.existsByRecurring_RecurringIdAndServiceDate(recurringId, date);
	}

	/** 종류별 시각 · 대수 규칙 (DB chk_exception_skip · chk_exception_override 와 같음) + 대수 범위 */
	private void checkTypeFields(RecurringExceptionRequest req) {
		if (req.vehicleCount() != null && (req.vehicleCount() < 1 || req.vehicleCount() > RecurringService.MAX_VEHICLE_COUNT)) {
			throw BusinessException
					.badRequest("차량 대수는 1대 이상 " + RecurringService.MAX_VEHICLE_COUNT + "대 이하로 입력해 주세요.");
		}
		switch (req.exceptionType()) {
		case SKIP -> {
			if (req.pickupTime() != null || req.vehicleCount() != null) {
				throw BusinessException.badRequest("쉬는 날에는 시각이나 대수를 정하지 않습니다.");
			}
		}
		case OVERRIDE -> {
			if (req.pickupTime() == null && req.vehicleCount() == null) {
				throw BusinessException.badRequest("바꿀 시각이나 대수 중 하나는 입력해 주세요.");
			}
		}
		case EXTRA -> {
			// 시각 · 대수는 선택 (없으면 규칙 값)
		}
		}
	}

	private String cleanReason(String reason) {
		if (reason == null || reason.isBlank()) {
			return null;
		}
		String r = reason.trim();
		if (r.length() > MAX_REASON_LENGTH) {
			throw BusinessException.badRequest("사유는 " + MAX_REASON_LENGTH + "자 이내로 입력해 주세요.");
		}
		return r;
	}

	private RecurringShipment lockedRule(Long userId, Long recurringId, String action) {
		RecurringShipment rule = recurringRepository.findByIdForUpdate(recurringId)
				.orElseThrow(() -> BusinessException.notFound("정기 배송을 찾을 수 없습니다."));
		checkOwner(rule, userId, action);
		if (rule.isEnded()) {
			throw BusinessException.conflict("종료된 정기 배송에는 예외를 정하거나 지울 수 없습니다.");
		}
		return rule;
	}

	private void checkOwner(RecurringShipment rule, Long userId, String action) {
		if (!rule.isOwnedBy(userId)) {
			throw BusinessException.forbidden("내 정기 배송만 " + action + " 수 있습니다.");
		}
	}
}
