package com.bootcamp.backend.assignment.service;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.List;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.function.Function;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.dto.AssignmentResponse;
import com.bootcamp.backend.assignment.dto.PendingAssignmentItem;
import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentApplication;
import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.assignment.repository.CompanyDispatchRepository;
import com.bootcamp.backend.assignment.repository.CompanyDispatchRepository.DispatchRef;
import com.bootcamp.backend.assignment.repository.ShipmentApplicationRepository;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository.DecisionRef;
import com.bootcamp.backend.assignment.service.ReviewSupport.Owner;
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
 * P3-5 기사의 배차 수락 · 거절 (지원서 선정 배차 · 회사 직접 배차 모두 PENDING 으로 시작, 10번 #1)
 * + P3-6a 배차 취소 (10번 #3: 출발 전만, 사유 필수) — 기사는 ACCEPTED 만, 회사(#12 와 같은 권한)는 PENDING · ACCEPTED.
 * 수락 잠금 순서: 요청 행 → 배차 → 기사 → 차량 (+ 새로 읽기). 차량은 배차에 정해진 차 그대로 → 조건 검사(P3-2)
 * 거절 · 취소 잠금 순서 (endAndReopen 하나): (묶음이면 기준 행) → 요청 행 → 배차 → 지원서.
 *   선정(기준 행 → 요청 행 → 지원서 → 기사 → 차량)과 같은 방향이라 거꾸로 잡는 곳이 없음.
 *   기사 출발(P4, 배차 행만 잠금)과는 배차 행에서 차례가 정해짐.
 * 모두 요청 행을 먼저 잠그므로 같은 배차의 수락 · 거절 · 취소는 차례로 처리되고, 늦은 쪽은 잠근 뒤 다시 본 상태로 409.
 * 10번 #16 응답 기한 (ShipmentAssignment.acceptDeadline, 계산 값): 지나면 수락 · 거절 409 "수락 기한이 지났습니다.",
 *   자동 만료(expire, 시스템)도 같은 endAndReopen → 늦게 온 수락 · 거절과 차례로 처리되고, 잠근 뒤 PENDING 이 아니면 건너뜀.
 */
@Service
@Transactional
@RequiredArgsConstructor
public class AssignmentDecisionServiceImpl implements AssignmentDecisionService {

	private static final String NOT_FOUND = "배차를 찾을 수 없습니다.";
	private static final String NOT_PENDING_ACCEPT = "수락 대기 중인 배차만 수락할 수 있습니다.";
	private static final String NOT_PENDING_REJECT = "수락 대기 중인 배차만 거절할 수 있습니다.";
	private static final String PENDING_REJECT_FIRST = "수락 대기 중인 배차는 거절해 주세요.";
	private static final String BEFORE_DEPARTURE = "출발 전에만 취소할 수 있습니다.";
	private static final String DRIVER_ONLY = "기사 회원만 이용할 수 있습니다.";
	private static final String CANCEL_OUTSIDER = "내 요청의 배차만 취소할 수 있습니다.";
	private static final String CANCEL_ROLE_ONLY = "배차 취소는 회사 관리자 · 배차 담당자만 할 수 있습니다.";
	private static final String REJECT_REASON_REQUIRED = "거절 사유를 입력해 주세요.";
	private static final String REJECT_REASON_TOO_LONG = "거절 사유는 500자까지 쓸 수 있습니다.";
	private static final String CANCEL_REASON_REQUIRED = "취소 사유를 입력해 주세요.";
	private static final String CANCEL_REASON_TOO_LONG = "취소 사유는 500자까지 쓸 수 있습니다.";
	private static final int REASON_MAX = 500;
	private static final String DEADLINE_PASSED = "수락 기한이 지났습니다.";
	private static final String EXPIRED_REASON = "수락 기한이 지나 자동으로 취소됐어요.";

	private final ShipmentRepository shipmentRepository;
	private final ShipmentAssignmentRepository assignmentRepository;
	private final ShipmentApplicationRepository applicationRepository;
	private final CompanyDispatchRepository dispatchRepository;
	private final DriverRepository driverRepository;
	private final VehicleRepository vehicleRepository;
	private final EligibilityService eligibilityService;
	private final ReviewSupport support;
	private final StatusHistoryService statusHistoryService;
	private final NotificationService notificationService;
	private final EntityManager entityManager;
	private final Clock clock;
    private final com.bootcamp.backend.request.service.RequestDeadlineTransition requestDeadline;
    private final com.bootcamp.backend.vehicle.service.CompanyVehicleLoanService vehicleLoans;

	/** endAndReopen 이 끝낸 배차 · 다시 연 요청 행 + 다시 공개됐는지 (상차 시각 전이면 공개, M1) */
	private record Ended(ShipmentAssignment assignment, Shipment shipment, boolean reopenedToDrivers) {
	}

	/**
	 * a. 값 조회 (내 배차만, 아니면 404)
	 * b. 요청 행 FOR UPDATE → 배차 FOR UPDATE → PENDING 인지 (아니면 409)
	 * c. 기사 FOR UPDATE → 배차의 차 FOR UPDATE + 새로 읽기 → 그 차로 조건 검사 (실패 = 그 검사의 상태 · 메시지, 배차는 PENDING 그대로)
	 * d. ACCEPTED + 이력 1행 (요청은 ASSIGNED 그대로) → 화주 알림
	 */
	@Override
	public AssignmentResponse accept(Long userId, Long assignmentId) {
		DecisionRef ref = ref(userId, assignmentId);
		LocalDateTime now = LocalDateTime.now(clock);
		Shipment shipment = lockRow(ref.getShipmentId()); // 수락은 행을 다시 열지 않으므로 묶음 기준 행은 안 잠금
		ShipmentAssignment assignment = lockAssignment(assignmentId, a -> pendingWithinDeadline(a, now,
				NOT_PENDING_ACCEPT));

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
	 * b~d. endAndReopen: PENDING 만 (아니면 409) → 배차 REJECTED, 요청 REQUESTED, 선정 배차면 지원서 CANCELLED, 이력 2행
	 * e. 화주 알림: 다시 공개 / 상차 시각이 지나 공개 안 됨 (M1)
	 */
	@Override
	public AssignmentResponse reject(Long userId, Long assignmentId, String reason) {
		String clean = cleanReason(reason, REJECT_REASON_REQUIRED, REJECT_REASON_TOO_LONG);
		DecisionRef ref = ref(userId, assignmentId);
		LocalDateTime now = LocalDateTime.now(clock);
		Ended ended = endAndReopen(ref.getShipmentId(), ref.getGroupId(), assignmentId, userId, clean,
				a -> pendingWithinDeadline(a, now, NOT_PENDING_REJECT), a -> a.reject(clean), now);

		notificationService.send(ended.shipment().getSenderUser().getUserId(),
				NotificationType.SHIPMENT_STATUS_CHANGED, "기사님이 배차를 거절했습니다",
				driverName(ended) + " 기사님이 [" + ApplicationServiceImpl.displayTitle(ended.shipment())
						+ "] 배차를 거절했습니다. 사유: " + clean + " " + reopenNote(ended),
				ended.shipment().getShipmentId());
		return AssignmentResponse.from(ended.assignment());
	}

	/**
	 * P3-6a 기사 취소 (POST /api/assignments/{id}/cancel). 사유 필수 (P3-6b, 본문 없으면 null → 400)
	 * a. 사유 다듬기 (필수 · 500자) → 값 조회 (내 배차만, 아니면 404)
	 * b~d. endAndReopen: ACCEPTED 만 — PENDING 은 거절로 (409), 출발 뒤 · 끝난 배차는 409
	 * e. 화주 알림 ASSIGNMENT_CANCELLED (사유 + 다시 공개 여부, M1)
	 */
	@Override
	public AssignmentResponse cancelByDriver(Long userId, Long assignmentId, String reason) {
		String clean = cleanReason(reason, CANCEL_REASON_REQUIRED, CANCEL_REASON_TOO_LONG);
		DecisionRef ref = ref(userId, assignmentId);
		Ended ended = endAndReopen(ref.getShipmentId(), ref.getGroupId(), assignmentId, userId, clean,
				a -> a.getStatus() == AssignmentStatus.ACCEPTED ? null
						: a.getStatus() == AssignmentStatus.PENDING ? PENDING_REJECT_FIRST : BEFORE_DEPARTURE,
				a -> a.cancel(clean), LocalDateTime.now(clock));

		notificationService.send(ended.shipment().getSenderUser().getUserId(), NotificationType.ASSIGNMENT_CANCELLED,
				"기사님이 배차를 취소했습니다",
				driverName(ended) + " 기사님이 [" + ApplicationServiceImpl.displayTitle(ended.shipment())
						+ "] 배차를 취소했습니다. 사유: " + clean + " " + reopenNote(ended),
				ended.shipment().getShipmentId());
		return AssignmentResponse.from(ended.assignment());
	}

	/**
	 * P3-6a 회사 취소 (POST /api/requests/{shipmentId}/assignments/{assignmentId}/cancel). 검사 순서는 직접 배차와 같음
	 * a. 값 조회: 이 요청의 배차인지 (아니면 404) → 권한 (#12: 회사 요청 = ACTIVE ADMIN · DISPATCHER, 개인 요청 = 보낸 사람) 403
	 *    → 사유 (필수 · 500자) 400
	 * b~d. endAndReopen: PENDING · ACCEPTED 만 (출발 뒤 · 끝난 배차는 409)
	 * e. 기사 알림 ASSIGNMENT_CANCELLED (사유)
	 */
	@Override
	public AssignmentResponse cancelByCompany(Long userId, Long shipmentId, Long assignmentId, String reason) {
		DispatchRef ref = dispatchRepository.findCancelRef(shipmentId, assignmentId)
				.orElseThrow(() -> BusinessException.notFound(NOT_FOUND));
		support.requireReviewer(userId, Owner.of(ref), CANCEL_OUTSIDER, CANCEL_ROLE_ONLY);
		String clean = cleanReason(reason, CANCEL_REASON_REQUIRED, CANCEL_REASON_TOO_LONG);
		Ended ended = endAndReopen(ref.getShipmentId(), ref.getGroupId(), assignmentId, userId, clean,
				a -> a.getStatus() == AssignmentStatus.PENDING || a.getStatus() == AssignmentStatus.ACCEPTED ? null
						: BEFORE_DEPARTURE,
				a -> a.cancel(clean), LocalDateTime.now(clock));

		notificationService.send(ended.assignment().getDriver().getUser().getUserId(),
				NotificationType.ASSIGNMENT_CANCELLED, "배차가 취소되었습니다",
				"[" + ApplicationServiceImpl.displayTitle(ended.shipment()) + "] 배차가 취소되었습니다. 사유: " + clean,
				ended.shipment().getShipmentId());
		return AssignmentResponse.from(ended.assignment());
	}

	/**
	 * 10번 #16 자동 만료 (actor = SYSTEM: 이력 변경자 null). 잠금 · 다시 여는 길은 거절 · 취소와 같은 endAndReopen.
	 * a. 요청 · 묶음 조회 (없으면 건너뜀)
	 * b~d. endAndReopen: 잠근 뒤 다시 봐서 PENDING 이고 기한이 지났을 때만 (그 사이 수락 · 거절됐으면 건너뜀)
	 *      → 배차 CANCELLED + 사유, 요청 REQUESTED, 선정 배차면 지원서 CANCELLED, 이력 2행
	 * e. 알림 ASSIGNMENT_CANCELLED: 기사 + 화주 (다시 공개 / 상차 시각이 지나 공개 안 됨, M1)
	 */
	@Override
	public boolean expire(Long assignmentId, LocalDateTime now) {
		DecisionRef ref = assignmentRepository.findExpiryRef(assignmentId).orElse(null);
		if (ref == null) {
			return false;
		}
		Ended ended;
		try {
			ended = endAndReopen(ref.getShipmentId(), ref.getGroupId(), assignmentId, null, EXPIRED_REASON,
					a -> {
						if (!a.isAcceptDeadlinePassed(now)) {
							throw new NotExpirable();
						}
						return null;
					}, a -> a.cancel(EXPIRED_REASON), now);
		} catch (NotExpirable skipped) {
			return false; // 이 메서드 안에서 잡으므로 트랜잭션은 rollback-only 가 되지 않음 (바뀐 것도 없음)
		}

		String title = "[" + ApplicationServiceImpl.displayTitle(ended.shipment()) + "] ";
		notificationService.send(ended.assignment().getDriver().getUser().getUserId(),
				NotificationType.ASSIGNMENT_CANCELLED, "배차가 취소되었습니다", title + "수락 기한이 지나 배차가 취소됐어요.",
				ended.shipment().getShipmentId());
		notificationService.send(ended.shipment().getSenderUser().getUserId(), NotificationType.ASSIGNMENT_CANCELLED,
				"기사님이 기한 안에 수락하지 않았습니다",
				title + (ended.reopenedToDrivers() ? "기사님이 기한 안에 수락하지 않아 다시 모집해요."
						: "기사님이 기한 안에 수락하지 않아 배차가 취소됐어요. 상차 시각이 지나 운송 요청도 자동 취소되었습니다."),
				ended.shipment().getShipmentId());
		return true;
	}

	/** 내 수락 대기 배차 (배정 오래된 순). source = 지원서 선정이면 APPLICATION, 아니면 DIRECT. + 응답 기한 */
	@Override
	@Transactional(readOnly = true)
	public List<PendingAssignmentItem> getPending(Long userId) {
		Driver driver = driverRepository.findByUser_UserId(userId)
				.orElseThrow(() -> BusinessException.forbidden(DRIVER_ONLY));
		return assignmentRepository
				.findByDriver_DriverIdAndStatusInOrderByAssignedAtAsc(driver.getDriverId(),
						EnumSet.of(AssignmentStatus.PENDING))
				.stream()
				.map(PendingAssignmentItem::from)
				.toList();
	}

	/** 수락 · 거절: 잠근 뒤 PENDING 인지 (아니면 notPendingMessage) → 응답 기한 전인지 (지났으면 "수락 기한이 지났습니다.") */
	private static String pendingWithinDeadline(ShipmentAssignment a, LocalDateTime now, String notPendingMessage) {
		if (a.getStatus() != AssignmentStatus.PENDING) {
			return notPendingMessage;
		}
		return a.isAcceptDeadlinePassed(now) ? DEADLINE_PASSED : null;
	}

	/** expire: 잠근 뒤 보니 만료할 게 아님 (이미 수락 · 거절 · 취소됐거나 기한 전) → 건너뜀 */
	private static final class NotExpirable extends RuntimeException {
		private static final long serialVersionUID = 1L;

		NotExpirable() {
			super(null, null, false, false);
		}
	}

	/**
	 * 거절 · 취소 공통 (배차를 끝내고 요청 행을 다시 REQUESTED 로). 권한 · 사유는 부르는 쪽이 이미 확인.
	 * 1. (묶음이면 기준 행) → 요청 행 FOR UPDATE
	 * 2. 배차 FOR UPDATE → 잠근 뒤의 배차(상태 · 기한)로 conflictFor (null = 통과, 아니면 그 메시지로 409)
	 * 3. 선정 배차면 지원서 FOR UPDATE
	 * 4. end (배차 REJECTED · CANCELLED + ended_at + 사유, 요청 REQUESTED) → 지원서 SELECTED → CANCELLED + cancelled_at
	 * 5. 이력 2행 (배차 · 요청, 같은 사유). actorUserId = null 이면 시스템 (자동 만료, 10번 #16)
	 */
	private Ended endAndReopen(Long shipmentId, UUID groupId, Long assignmentId, Long actorUserId, String reason,
			Function<ShipmentAssignment, String> conflictFor, Consumer<ShipmentAssignment> end, LocalDateTime now) {
		Shipment shipment = lockForReopen(shipmentId, groupId);
		ShipmentAssignment assignment = lockAssignment(assignmentId, conflictFor);
		ShipmentApplication application = assignment.getShipmentApplication() == null ? null
				: applicationRepository.findByIdForUpdate(assignment.getShipmentApplication().getShipmentApplicationId())
						.orElseThrow();

		AssignmentStatus assignmentBefore = assignment.getStatus();
		ShipmentStatus shipmentBefore = shipment.getStatus();
		end.accept(assignment);
        vehicleLoans.detach(assignmentId);
		if (application != null) {
			application.cancel(now);
		}
		statusHistoryService.recordAssignment(assignment, assignmentBefore, actorUserId, reason);
		statusHistoryService.recordShipment(shipment, shipmentBefore, actorUserId, reason);
        entityManager.flush(); // Deadline protection must see the assignment's new closed state.
        requestDeadline.closeLocked(shipment, now, false);
		return new Ended(assignment, shipment, shipment.getPickupAt().isAfter(now));
	}

	private DecisionRef ref(Long userId, Long assignmentId) {
		return assignmentRepository.findDecisionRef(assignmentId, userId)
				.orElseThrow(() -> BusinessException.notFound(NOT_FOUND));
	}

	/**
	 * 행을 다시 REQUESTED 로 여는 쪽: 묶음이면 기준 행(번호가 가장 작은 행)을 먼저 잠금
	 * (ShipmentRepository.findAnchorIdInGroup — 선정의 "남은 행이 없으면 나머지 거절"과 엇갈리지 않게) → 배차의 요청 행
	 */
	private Shipment lockForReopen(Long shipmentId, UUID groupId) {
		if (groupId != null) {
			shipmentRepository.findByIdForUpdate(shipmentRepository.findAnchorIdInGroup(groupId));
		}
		return lockRow(shipmentId);
	}

	private Shipment lockRow(Long shipmentId) {
		return shipmentRepository.findByIdForUpdate(shipmentId)
				.orElseThrow(() -> BusinessException.notFound(NOT_FOUND));
	}

	/** 배차 FOR UPDATE → 잠근 뒤 배차로 확인. conflictFor 가 메시지를 돌려주면 409 */
	private ShipmentAssignment lockAssignment(Long assignmentId, Function<ShipmentAssignment, String> conflictFor) {
		ShipmentAssignment assignment = assignmentRepository.findByIdForUpdate(assignmentId)
				.orElseThrow(() -> BusinessException.notFound(NOT_FOUND));
		String conflict = conflictFor.apply(assignment);
		if (conflict != null) {
			throw BusinessException.conflict(conflict);
		}
		return assignment;
	}

	private static String driverName(Ended ended) {
		return ended.assignment().getDriver().getUser().getName();
	}

	private static String reopenNote(Ended ended) {
        if (ended.shipment().getStatus() == ShipmentStatus.CANCELLED) return "상차 시각이 지나 운송 요청도 자동 취소되었습니다.";
		return ended.reopenedToDrivers() ? "요청이 다시 공개되어 새 지원을 받습니다."
				: "상차 시각이 지나 기사에게 다시 공개하지 않았습니다.";
	}

	private static String cleanReason(String raw, String requiredMessage, String tooLongMessage) {
		if (raw == null || raw.isBlank()) {
			throw BusinessException.badRequest(requiredMessage);
		}
		String r = raw.trim();
		if (r.length() > REASON_MAX) {
			throw BusinessException.badRequest(tooLongMessage);
		}
		return r;
	}
}
