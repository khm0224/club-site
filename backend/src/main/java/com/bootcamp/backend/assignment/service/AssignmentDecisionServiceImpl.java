package com.bootcamp.backend.assignment.service;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.dto.AssignmentResponse;
import com.bootcamp.backend.assignment.dto.PendingAssignmentItem;
import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentApplication;
import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.assignment.repository.ShipmentApplicationRepository;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository.DecisionRef;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.history.service.StatusHistoryService;
import com.bootcamp.backend.notification.entity.NotificationType;
import com.bootcamp.backend.notification.service.NotificationService;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.request.repository.ShipmentRepository;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.repository.DriverRepository;
import com.bootcamp.backend.vehicle.entity.Vehicle;
import com.bootcamp.backend.vehicle.repository.VehicleRepository;

import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;

/**
 * P3-5 기사의 배차 수락 · 거절 (지원서 선정 배차 · 회사 직접 배차 모두 PENDING 으로 시작, 10번 #1).
 * 수락 잠금 순서: 요청 행 → 배차 → 기사 → 차량 (+ 새로 읽기). 차량은 배차에 정해진 차 그대로 → 조건 검사(P3-2)
 * 거절 잠금 순서: (묶음이면 기준 행) → 요청 행 → 배차 → 지원서.
 *   선정(기준 행 → 요청 행 → 지원서 → 기사 → 차량)과 같은 방향이라 거꾸로 잡는 곳이 없음.
 * 둘 다 요청 행을 먼저 잠그므로 같은 배차의 수락 · 거절은 차례로 처리되고, 늦은 쪽은 잠근 뒤 다시 본 상태로 409.
 */
@Service
@Transactional
@RequiredArgsConstructor
public class AssignmentDecisionServiceImpl implements AssignmentDecisionService {

	private static final String NOT_FOUND = "배차를 찾을 수 없습니다.";
	private static final String NOT_PENDING_ACCEPT = "수락 대기 중인 배차만 수락할 수 있습니다.";
	private static final String NOT_PENDING_REJECT = "수락 대기 중인 배차만 거절할 수 있습니다.";
	private static final String DRIVER_ONLY = "기사 회원만 이용할 수 있습니다.";
	private static final String REASON_REQUIRED = "거절 사유를 입력해 주세요.";
	private static final String REASON_TOO_LONG = "거절 사유는 500자까지 쓸 수 있습니다.";
	private static final int REASON_MAX = 500;

	private final ShipmentRepository shipmentRepository;
	private final ShipmentAssignmentRepository assignmentRepository;
	private final ShipmentApplicationRepository applicationRepository;
	private final DriverRepository driverRepository;
	private final VehicleRepository vehicleRepository;
	private final EligibilityService eligibilityService;
	private final StatusHistoryService statusHistoryService;
	private final NotificationService notificationService;
	private final EntityManager entityManager;
	private final Clock clock;

	/**
	 * a. 값 조회 (내 배차만, 아니면 404)
	 * b. 요청 행 FOR UPDATE → 배차 FOR UPDATE → PENDING 인지 (아니면 409)
	 * c. 기사 FOR UPDATE → 배차의 차 FOR UPDATE + 새로 읽기 → 그 차로 조건 검사 (실패 = 그 검사의 상태 · 메시지, 배차는 PENDING 그대로)
	 * d. ACCEPTED + 이력 1행 (요청은 ASSIGNED 그대로) → 화주 알림
	 */
	@Override
	public AssignmentResponse accept(Long userId, Long assignmentId) {
		DecisionRef ref = ref(userId, assignmentId);
		Shipment shipment = lockRow(ref.getShipmentId()); // 수락은 행을 다시 열지 않으므로 묶음 기준 행은 안 잠금
		ShipmentAssignment assignment = lockPending(assignmentId, NOT_PENDING_ACCEPT);

		Driver driver = driverRepository.findByUserIdForUpdateTimeout(userId)
				.orElseThrow(() -> BusinessException.forbidden(DRIVER_ONLY));
		Vehicle vehicle = vehicleRepository.findByIdForUpdate(assignment.getVehicle().getVehicleId())
				.orElseThrow(() -> BusinessException.badRequest(EligibilityService.NO_VEHICLE));
		entityManager.refresh(vehicle); // 잠금 전에 읽어 둔 차 상태가 아니라 잠근 뒤의 값으로 검사
		eligibilityService.assertEligible(driver, shipment, vehicle.getVehicleId());

		assignment.accept();
		statusHistoryService.recordAssignment(assignment, AssignmentStatus.PENDING, userId, null);

		notificationService.send(shipment.getSenderUser().getUserId(), NotificationType.SHIPMENT_STATUS_CHANGED,
				"기사님이 배차를 수락했습니다",
				driver.getUser().getName() + " 기사님이 [" + ApplicationServiceImpl.displayTitle(shipment)
						+ "] 배차를 수락했습니다.",
				shipment.getShipmentId());
		return AssignmentResponse.from(assignment);
	}

	/**
	 * a. 사유 다듬기 (잠그기 전, 필수 · 500자) → 값 조회 (내 배차만)
	 * b. (묶음이면 기준 행) → 요청 행 → 배차 FOR UPDATE → PENDING 인지 (아니면 409)
	 * c. 배차 REJECTED + ended_at + 사유, 요청 REQUESTED. 선정 배차면 그 지원서 CANCELLED (같은 기사가 다시 지원 가능)
	 * d. 이력 2행 (배차 · 요청) → 화주 알림: 다시 공개 / 상차 시각이 지나 공개 안 됨 (M1)
	 */
	@Override
	public AssignmentResponse reject(Long userId, Long assignmentId, String reason) {
		String clean = cleanReason(reason);
		DecisionRef ref = ref(userId, assignmentId);
		Shipment shipment = lockForReopen(ref);
		ShipmentAssignment assignment = lockPending(assignmentId, NOT_PENDING_REJECT);
		LocalDateTime now = LocalDateTime.now(clock);

		ShipmentApplication application = assignment.getShipmentApplication() == null ? null
				: applicationRepository.findByIdForUpdate(assignment.getShipmentApplication().getShipmentApplicationId())
						.orElseThrow();

		ShipmentStatus shipmentBefore = shipment.getStatus();
		assignment.reject(clean);
		if (application != null) {
			application.cancel(now);
		}
		statusHistoryService.recordAssignment(assignment, AssignmentStatus.PENDING, userId, clean);
		statusHistoryService.recordShipment(shipment, shipmentBefore, userId, clean);

		String title = ApplicationServiceImpl.displayTitle(shipment);
		String next = shipment.getPickupAt().isAfter(now) ? "요청이 다시 공개되어 새 지원을 받습니다."
				: "상차 시각이 지나 기사에게 다시 공개하지 않았습니다.";
		notificationService.send(shipment.getSenderUser().getUserId(), NotificationType.SHIPMENT_STATUS_CHANGED,
				"기사님이 배차를 거절했습니다",
				assignment.getDriver().getUser().getName() + " 기사님이 [" + title + "] 배차를 거절했습니다. 사유: " + clean
						+ " " + next,
				shipment.getShipmentId());
		return AssignmentResponse.from(assignment);
	}

	/** 내 수락 대기 배차 (배정 오래된 순). source = 지원서 선정이면 APPLICATION, 아니면 DIRECT */
	@Override
	@Transactional(readOnly = true)
	public List<PendingAssignmentItem> getPending(Long userId) {
		Driver driver = driverRepository.findByUser_UserId(userId)
				.orElseThrow(() -> BusinessException.forbidden(DRIVER_ONLY));
		return assignmentRepository
				.findByDriver_DriverIdAndStatusInOrderByAssignedAtAsc(driver.getDriverId(),
						EnumSet.of(AssignmentStatus.PENDING))
				.stream()
				.map(a -> new PendingAssignmentItem(AssignmentResponse.from(a),
						a.getShipmentApplication() == null ? PendingAssignmentItem.Source.DIRECT
								: PendingAssignmentItem.Source.APPLICATION))
				.toList();
	}

	private DecisionRef ref(Long userId, Long assignmentId) {
		return assignmentRepository.findDecisionRef(assignmentId, userId)
				.orElseThrow(() -> BusinessException.notFound(NOT_FOUND));
	}

	/**
	 * 행을 다시 REQUESTED 로 여는 쪽: 묶음이면 기준 행(번호가 가장 작은 행)을 먼저 잠금
	 * (ShipmentRepository.findAnchorIdInGroup — 선정의 "남은 행이 없으면 나머지 거절"과 엇갈리지 않게) → 배차의 요청 행
	 */
	private Shipment lockForReopen(DecisionRef ref) {
		UUID groupId = ref.getGroupId();
		if (groupId != null) {
			shipmentRepository.findByIdForUpdate(shipmentRepository.findAnchorIdInGroup(groupId));
		}
		return lockRow(ref.getShipmentId());
	}

	private Shipment lockRow(Long shipmentId) {
		return shipmentRepository.findByIdForUpdate(shipmentId)
				.orElseThrow(() -> BusinessException.notFound(NOT_FOUND));
	}

	private ShipmentAssignment lockPending(Long assignmentId, String notPendingMessage) {
		ShipmentAssignment assignment = assignmentRepository.findByIdForUpdate(assignmentId)
				.orElseThrow(() -> BusinessException.notFound(NOT_FOUND));
		if (assignment.getStatus() != AssignmentStatus.PENDING) {
			throw BusinessException.conflict(notPendingMessage);
		}
		return assignment;
	}

	private static String cleanReason(String raw) {
		if (raw == null || raw.isBlank()) {
			throw BusinessException.badRequest(REASON_REQUIRED);
		}
		String r = raw.trim();
		if (r.length() > REASON_MAX) {
			throw BusinessException.badRequest(REASON_TOO_LONG);
		}
		return r;
	}
}
