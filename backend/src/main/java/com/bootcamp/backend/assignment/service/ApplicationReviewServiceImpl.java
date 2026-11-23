package com.bootcamp.backend.assignment.service;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.dto.ApplicantItem;
import com.bootcamp.backend.assignment.dto.ApplicationResponse;
import com.bootcamp.backend.assignment.dto.SelectResponse;
import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentApplication;
import com.bootcamp.backend.assignment.entity.ShipmentApplicationStatus;
import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.assignment.repository.ShipmentApplicationRepository;
import com.bootcamp.backend.assignment.repository.ShipmentApplicationRepository.ReviewRef;
import com.bootcamp.backend.assignment.service.ReviewSupport.Owner;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.file.ProfileImageUrls;
import com.bootcamp.backend.report.service.SanctionService;
import com.bootcamp.backend.notification.entity.NotificationType;
import com.bootcamp.backend.notification.service.NotificationService;
import com.bootcamp.backend.rating.dto.RatingSummary;
import com.bootcamp.backend.rating.service.RatingService;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.request.repository.ShipmentRepository;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.repository.DriverRepository;
import com.bootcamp.backend.user.service.UserBlockService;
import com.bootcamp.backend.vehicle.entity.Vehicle;
import com.bootcamp.backend.vehicle.repository.VehicleRepository;

import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;

/**
 * P3-4 화주 · 회사 담당자의 지원자 목록 · 선정 · 거절.
 * 권한 (10번 #12): 개인 요청 = 보낸 사람 본인. 회사 요청 = 보기는 보낸 사람 + 그 회사 ACTIVE 소속 누구나,
 *   선정 · 거절은 그 회사 ACTIVE 소속 중 ADMIN · DISPATCHER 만 (REQUESTER 는 보기만).
 * 선정 잠금 순서: (묶음이면 기준 행) → 대상 요청 행 → (정기 우선 제안, 기한 지난 것을 닫을 때만) → 지원서 → 기사 → 차량 → 자동 거절할 나머지 지원서.
 *   P5-4 정기 우선 제안 수락(기준 행 → 요청 행 → 제안 → 기사 → 차량 → 나머지 지원서)과도 같은 방향.
 *   지원(요청 FOR SHARE → 기사) · 기사 배차 수락(요청 → 배차 → 기사 → 차량) · 기사 배차 거절 · 배차 취소(기준 행 → 요청 → 배차 → 지원서)
 *   · 회사 직접 배차(기준 행 → 요청 → 기사 → 차량 → 나머지 지원서) · 철회 · 거절(지원서 한 행만)과 거꾸로 잡는 곳이 없음.
 * 권한 · 행 잠금 · 자동 거절 · 조건 검사는 ReviewSupport (직접 배차와 같이 씀).
 */
@Service
@Transactional
@RequiredArgsConstructor
public class ApplicationReviewServiceImpl implements ApplicationReviewService {

	private static final String APP_NOT_FOUND = "지원서를 찾을 수 없습니다.";
	private static final String NOT_PENDING_SELECT = "검토 중인 지원서만 선정할 수 있습니다.";
	private static final String NOT_PENDING_REJECT = "검토 중인 지원서만 거절할 수 있습니다.";
	private static final String REVIEWER_ONLY = "지원자 선정 · 거절은 회사 관리자 · 배차 담당자만 할 수 있습니다.";
	private static final String OUTSIDER_VIEW = "내 요청만 볼 수 있습니다.";
	private static final String OUTSIDER_REVIEW = "내 요청의 지원서만 처리할 수 있습니다.";
	private static final String REASON_REQUIRED = "거절 사유를 입력해 주세요.";
	private static final String REASON_TOO_LONG = "거절 사유는 500자까지 쓸 수 있습니다.";
	private static final int REASON_MAX = 500;

	/** PENDING 먼저, 그 안에서 지원 시각 · 번호 오래된 순 */
	private static final Comparator<ShipmentApplication> ORDER = Comparator
			.comparing((ShipmentApplication a) -> a.getStatus() != ShipmentApplicationStatus.PENDING)
			.thenComparing(ShipmentApplication::getAppliedAt)
			.thenComparing(ShipmentApplication::getShipmentApplicationId);

	private final ShipmentRepository shipmentRepository;
	private final ShipmentApplicationRepository applicationRepository;
	private final DriverRepository driverRepository;
	private final VehicleRepository vehicleRepository;
	private final EligibilityService eligibilityService;
	private final AssignmentCreator assignmentCreator;
	private final ReviewSupport support;
	private final SanctionService sanctionService;
	private final NotificationService notificationService;
	private final RatingService ratingService;
	private final UserBlockService userBlockService;
	private final EntityManager entityManager;
	private final Clock clock;

	// ===== 목록 =====

	/**
	 * 묶음이면 묶음 모든 행의 지원서. check(PENDING 만) = 지금 선정하면 통과하는지 (읽기 전용 evaluate).
	 * 검사 대상 행: 지원서의 행이 REQUESTED 면 그 행, 이미 배차됐으면 선정 때 옮겨 갈 행 (묶음의 남은 가장 작은 행).
	 * 옮길 행이 없으면 (단독이 배차됨 · 묶음 다 참) "이미 배차된 요청입니다."
	 */
	@Override
	@Transactional(readOnly = true)
	public List<ApplicantItem> getApplicants(Long userId, Long shipmentId, ShipmentApplicationStatus status) {
		Shipment shipment = shipmentRepository.findById(shipmentId)
				.orElseThrow(() -> BusinessException.notFound(ReviewSupport.NOT_FOUND));
		if (!support.canView(userId, Owner.of(shipment))) {
			throw BusinessException.forbidden(OUTSIDER_VIEW);
		}
		UUID groupId = shipment.getGroupId();
        boolean separatePlans = shipmentRepository.hasDistinctPlans(groupId);
		List<ShipmentApplication> apps = groupId == null || separatePlans ? applicationRepository.findByShipment_ShipmentId(shipmentId)
				: applicationRepository.findByShipment_GroupId(groupId);
		// P6 차단 (B5): 요청 보낸 사람과 차단 관계(어느 쪽이 차단했든)인 기사의 지원서는 목록에서 뺌 → 선정도 404
		Long senderUserId = shipment.getSenderUser().getUserId();
		apps = apps.stream()
				.filter(a -> !userBlockService.isBlockedBetween(a.getDriver().getUser().getUserId(), senderUserId))
				.toList();

		LocalDateTime now = LocalDateTime.now(clock);
		Shipment moveTarget = groupId == null || separatePlans ? null
				: Optional.ofNullable(shipmentRepository.findOpenIdInGroup(groupId, now))
						.flatMap(shipmentRepository::findById).orElse(null);
		return apps.stream().filter(a -> status == null || a.getStatus() == status).sorted(ORDER)
				.map(a -> toItem(a, moveTarget)).toList();
	}

	private ApplicantItem toItem(ShipmentApplication a, Shipment moveTarget) {
		Driver d = a.getDriver();
		Vehicle v = a.getVehicle();
		var vehicle = v == null ? null
				: new ApplicantItem.VehicleBrief(v.getVehicleId(), v.getPlateNumber(), v.getVehicleType(),
						v.getTonnage(), v.isLift());
		ApplicantItem.Check check = null;
		if (a.getStatus() == ShipmentApplicationStatus.PENDING) {
			Shipment target = a.getShipment().getStatus() == ShipmentStatus.REQUESTED ? a.getShipment() : moveTarget;
			if (target == null) {
				check = new ApplicantItem.Check(false, ReviewSupport.TAKEN);
			} else {
				EligibilityResult r = eligibilityService.evaluate(d, target, v == null ? null : v.getVehicleId(),a.getVehicleUsageType());
				check = new ApplicantItem.Check(r.eligible(), r.blockedReason());
			}
		}
		// P6-3 기사 평균 점수 (지원자는 몇 명이라 지원자마다 1번 조회)
		RatingSummary rating = ratingService.summary(d.getUser().getUserId());
		return new ApplicantItem(ApplicationResponse.from(a),
				new ApplicantItem.DriverBrief(d.getDriverId(), d.getUser().getName(), rating.average(), rating.count(),
						ProfileImageUrls.of(d.getProfileImagePath())),
				vehicle, check);
	}

	// ===== 선정 =====

	/**
	 * a. 값 조회(엔티티 안 읽음) → 권한
	 * b. 요청 행 FOR UPDATE (묶음이면 기준 행 먼저). 배차됐으면 묶음은 남은 가장 작은 행을 잠가 거기로, 단독은 409.
	 *    그 행에 정기 우선 제안이 걸려 있으면 409 (P5-4, ReviewSupport.lockRow)
	 * c. 지원서 FOR UPDATE → PENDING 인지 (철회와 같은 행 잠금 → 둘 중 하나만 통과)
	 * d. 기사 FOR UPDATE → 조건 검사(쓸 차) → 그 차 FOR UPDATE + 새로 읽기 → 같은 차로 다시 검사 (T5 회사 차 공유)
	 * e. 지원서 SELECTED + 확정 차량 + 검토자 (묶음이면 행 옮기기)
	 * f. 배차 PENDING (AssignmentCreator: 지원서 UPDATE 를 먼저 flush → 배차 INSERT → 요청 ASSIGNED → 이력 2행)
	 * g. 나머지 PENDING 자동 거절 (단독: 같은 행 / 묶음: 남은 행이 없을 때만 묶음 전체)
	 * h. 알림: 선정 기사 APPLICATION_SELECTED, 거절된 기사 APPLICATION_REJECTED
	 * 기사의 다른 요청 PENDING 지원서는 그대로 둠
	 */
	@Override
	public SelectResponse select(Long userId, Long shipmentApplicationId, Long vehicleIdOrNull) {
		ReviewRef ref = applicationRepository.findReviewRef(shipmentApplicationId)
				.orElseThrow(() -> BusinessException.notFound(APP_NOT_FOUND));
		support.requireReviewer(userId, Owner.of(ref), OUTSIDER_REVIEW, REVIEWER_ONLY);
		// 선정하는 사람이 일시 정지 중이면 새 배차를 못 만듦 (3차 C1). 정지 중인 기사를 고르는 쪽은 EligibilityService 가 막음
		sanctionService.requireNotSuspended(userId, "지원자를 선정할");
		LocalDateTime now = LocalDateTime.now(clock);

		Shipment row = support.lockRow(ref.getShipmentId(), ref.getGroupId(), now);

		ShipmentApplication application = applicationRepository.findByIdForUpdate(shipmentApplicationId)
				.orElseThrow(() -> BusinessException.notFound(APP_NOT_FOUND));
		if (application.getStatus() != ShipmentApplicationStatus.PENDING) {
			throw BusinessException.conflict(NOT_PENDING_SELECT);
		}

		Driver driver = driverRepository.findByUserIdForUpdateTimeout(ref.getDriverUserId())
				.orElseThrow(() -> BusinessException.notFound(APP_NOT_FOUND));
		// P6 차단 (B5): 보낸 사람과 차단 관계면 목록에서 숨긴 지원서와 같게 404 (기사 잠금 뒤, 아직 아무것도 안 바꿈)
		if (userBlockService.isBlockedBetween(ref.getDriverUserId(), ref.getSenderUserId())) {
			throw BusinessException.notFound(APP_NOT_FOUND);
		}
		Long wanted = vehicleIdOrNull != null ? vehicleIdOrNull
				: application.getVehicle() == null ? null : application.getVehicle().getVehicleId();
		Vehicle picked = support.eligible(driver, row, wanted,application.getVehicleUsageType());
		Vehicle vehicle = vehicleRepository.findByIdForUpdate(picked.getVehicleId())
				.orElseThrow(() -> BusinessException.badRequest(EligibilityService.NO_VEHICLE));
		entityManager.refresh(vehicle); // 잠금 전에 읽어 둔 차 상태가 아니라 잠근 뒤의 값으로 다시 검사
		support.eligible(driver, row, vehicle.getVehicleId(),application.getVehicleUsageType());

		User reviewer = entityManager.getReference(User.class, userId);
		if (!application.getShipment().getShipmentId().equals(row.getShipmentId())) {
			application.moveTo(row);
		}
		application.select(vehicle, reviewer, now);

		ShipmentAssignment assignment = assignmentCreator.create(row, driver, vehicle, application, userId,
				AssignmentStatus.PENDING);

		List<ShipmentApplication> rejected = support.autoReject(row, application.getShipmentApplicationId(),
				reviewer, now);

		notificationService.send(driver.getUser().getUserId(), NotificationType.APPLICATION_SELECTED,
				"지원이 선정되었습니다",
				"[" + ApplicationServiceImpl.displayTitle(row) + "]에 선정되었습니다. 배차를 확인하고 수락해 주세요.",
				row.getShipmentId());
		rejected.forEach(a -> support.notifyRejected(a, ReviewSupport.AUTO_REJECT));
		return new SelectResponse(ApplicationResponse.from(application), assignment.getShipmentAssignmentId(),
				assignment.getStatus());
	}

	// ===== 거절 =====

	/** 사유 필수 (500자까지). 지원서 한 행만 잠금 → PENDING 이 아니면 409 */
	@Override
	public ApplicationResponse reject(Long userId, Long shipmentApplicationId, String reason) {
		ReviewRef ref = applicationRepository.findReviewRef(shipmentApplicationId)
				.orElseThrow(() -> BusinessException.notFound(APP_NOT_FOUND));
		support.requireReviewer(userId, Owner.of(ref), OUTSIDER_REVIEW, REVIEWER_ONLY);
		String clean = cleanReason(reason);

		ShipmentApplication application = applicationRepository.findByIdForUpdate(shipmentApplicationId)
				.orElseThrow(() -> BusinessException.notFound(APP_NOT_FOUND));
		if (application.getStatus() != ShipmentApplicationStatus.PENDING) {
			throw BusinessException.conflict(NOT_PENDING_REJECT);
		}
		application.reject(clean, entityManager.getReference(User.class, userId), LocalDateTime.now(clock));
		support.notifyRejected(application, clean);
		return ApplicationResponse.from(application);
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
