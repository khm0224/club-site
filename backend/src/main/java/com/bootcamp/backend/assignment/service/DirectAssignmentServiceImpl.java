package com.bootcamp.backend.assignment.service;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.dto.AssignableDriverItem;
import com.bootcamp.backend.assignment.dto.DirectAssignResponse;
import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentApplication;
import com.bootcamp.backend.assignment.entity.ShipmentApplicationStatus;
import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.assignment.repository.CompanyDispatchRepository;
import com.bootcamp.backend.assignment.repository.CompanyDispatchRepository.CompanyDriverRow;
import com.bootcamp.backend.assignment.repository.CompanyDispatchRepository.DispatchRef;
import com.bootcamp.backend.assignment.repository.ShipmentApplicationRepository;
import com.bootcamp.backend.assignment.service.ReviewSupport.Owner;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.report.service.SanctionService;
import com.bootcamp.backend.notification.entity.NotificationType;
import com.bootcamp.backend.notification.service.NotificationService;
import com.bootcamp.backend.request.entity.RequestType;
import com.bootcamp.backend.request.entity.Shipment;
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
 * P3-5b 회사 직접 배차: 회사 요청을 지원서 없이 우리 회사 ACTIVE 소속 기사(DRIVER 역할)에게 배차 PENDING
 * (shipment_application_id NULL → 기사 수락 대기 목록에서 DIRECT). 기사는 P3-5 수락 · 거절로 처리.
 * 권한 (10번 #12): 그 회사 ACTIVE 소속 중 ADMIN · DISPATCHER. 개인 요청은 직접 배차 불가 (수정_단순 2-2: 지원자 중에서 선정).
 * 잠금 순서: (묶음이면 기준 행) → 대상 요청 행 → 기사 → 차량 → 자동 거절할 나머지 지원서.
 *   선정(기준 행 → 요청 행 → 지원서 → 기사 → 차량 → 나머지 지원서)에서 선정 지원서만 빠진 같은 방향.
 * 권한 · 행 잠금 · 자동 거절 · 조건 검사는 선정과 같은 ReviewSupport.
 */
@Service
@Transactional
@RequiredArgsConstructor
public class DirectAssignmentServiceImpl implements DirectAssignmentService {

	private static final String ROLE_ONLY = "직접 배차는 회사 관리자 · 배차 담당자만 할 수 있습니다.";
	private static final String OUTSIDER = "내 요청만 배차할 수 있습니다.";
	private static final String PERSONAL = "개인 요청은 직접 배차할 수 없습니다. 지원자 중에서 선정해 주세요.";
	private static final String DRIVER_REQUIRED = "기사를 선택해 주세요.";
	private static final String NOT_OUR_DRIVER = "우리 회사 소속 기사님만 직접 배차할 수 있습니다.";
	private static final String APPLIED = "지원한 기사님은 지원자 목록에서 선정해 주세요.";
	private static final String BLOCKED = "배차할 수 없는 기사님입니다.";

	private final ShipmentRepository shipmentRepository;
	private final ShipmentApplicationRepository applicationRepository;
	private final CompanyDispatchRepository dispatchRepository;
	private final DriverRepository driverRepository;
	private final VehicleRepository vehicleRepository;
	private final EligibilityService eligibilityService;
	private final AssignmentCreator assignmentCreator;
	private final ReviewSupport support;
	private final SanctionService sanctionService;
	private final NotificationService notificationService;
	private final UserBlockService userBlockService;
	private final EntityManager entityManager;
	private final Clock clock;

	/**
	 * a. 값 조회(엔티티 안 읽음) → 권한 (외부인 403 먼저: 개인 요청인지 알 수 없게) → 개인 요청 400 → 기사 선택 · 우리 회사 소속 400
	 * b. 요청 행 FOR UPDATE (묶음이면 기준 행 먼저). 배차됐으면 묶음은 남은 가장 작은 행, 없으면 409.
	 *    그 행에 정기 우선 제안이 걸려 있으면 409 (P5-4, ReviewSupport.lockRow)
	 * c. 기사 FOR UPDATE → 이 요청(묶음 전체)에 검토 중 지원서가 있으면 409 (지원과 같은 기사 행 잠금 뒤라 동시 지원과 엇갈리지 않음)
	 * d. 조건 검사(쓸 차) → 그 차 FOR UPDATE + 새로 읽기 → 같은 차로 다시 검사. 실패는 화주에게 400 + 같은 메시지
	 * e. 배차 PENDING (AssignmentCreator: 운송사 · 소속 → 배차 INSERT → 요청 ASSIGNED → 이력 2행)
	 * f. 나머지 PENDING 자동 거절 (결정 #2, 선정과 같음)
	 * g. 알림: 기사 SHIPMENT_STATUS_CHANGED, 거절된 기사 APPLICATION_REJECTED
	 */
	@Override
	public DirectAssignResponse assign(Long userId, Long shipmentId, Long driverId, Long vehicleIdOrNull) {
		DispatchRef ref = requireAssignable(userId, shipmentId);
		// 배차하는 사람이 일시 정지 중이면 새 배차를 못 만듦 (3차 C1). 정지 중인 기사는 EligibilityService 가 막음
		sanctionService.requireNotSuspended(userId, "기사를 직접 배차할");
		if (driverId == null) {
			throw BusinessException.badRequest(DRIVER_REQUIRED);
		}
		Long driverUserId = dispatchRepository.findActiveDriverUserId(ref.getSenderCompanyId(), driverId)
				.orElseThrow(() -> BusinessException.badRequest(NOT_OUR_DRIVER));
		LocalDateTime now = LocalDateTime.now(clock);

		Shipment row = support.lockRow(ref.getShipmentId(), ref.getGroupId(), now);
		if (row.awaitingPrepayment()) {
			throw BusinessException.conflict("선불 입금이 확인된 뒤에 배차할 수 있어요.");
		}

		Driver driver = driverRepository.findByUserIdForUpdateTimeout(driverUserId)
				.orElseThrow(() -> BusinessException.badRequest(NOT_OUR_DRIVER));
		if (applicationRepository.findPendingOf(driver.getDriverId(), row,
                shipmentRepository.hasDistinctPlans(row.getGroupId())).isPresent()) {
			throw BusinessException.conflict(APPLIED);
		}
		// P6 차단 (B5): 보낸 사람과 차단 관계면 400 (후보 목록에서도 빠짐, 기사 잠금 뒤 · 아직 아무것도 안 바꿈)
		if (userBlockService.isBlockedBetween(driverUserId, ref.getSenderUserId())) {
			throw BusinessException.badRequest(BLOCKED);
		}
		Vehicle picked = support.eligible(driver, row, vehicleIdOrNull);
		Vehicle vehicle = vehicleRepository.findByIdForUpdate(picked.getVehicleId())
				.orElseThrow(() -> BusinessException.badRequest(EligibilityService.NO_VEHICLE));
		entityManager.refresh(vehicle); // 잠금 전에 읽어 둔 차 상태가 아니라 잠근 뒤의 값으로 다시 검사
		support.eligible(driver, row, vehicle.getVehicleId());

		ShipmentAssignment assignment = assignmentCreator.create(row, driver, vehicle, null, userId,
				AssignmentStatus.PENDING);
		User assigner = entityManager.getReference(User.class, userId);
		List<ShipmentApplication> rejected = support.autoReject(row, null, assigner, now);

		notificationService.send(driver.getUser().getUserId(), NotificationType.SHIPMENT_STATUS_CHANGED,
				"새 배차 요청이 왔습니다",
				"[" + ApplicationServiceImpl.displayTitle(row) + "] 배차를 확인하고 수락 · 거절해 주세요.",
				row.getShipmentId());
		rejected.forEach(a -> support.notifyRejected(a, ReviewSupport.AUTO_REJECT));

		return new DirectAssignResponse(assignment.getShipmentAssignmentId(), assignment.getStatus(),
				row.getShipmentId(),
				new DirectAssignResponse.DriverBrief(driver.getDriverId(), driver.getUser().getName()),
				new DirectAssignResponse.VehicleBrief(vehicle.getVehicleId(), vehicle.getPlateNumber()));
	}

	/**
	 * 우리 회사 ACTIVE 소속 기사 (이름순) + check: 직접 배차가 쓸 행(assign 과 같은 규칙) 기준 읽기 전용 evaluate.
	 * 배차할 행이 없으면 모두 "이미 배차된 요청입니다.", 이 요청(묶음 전체)에 검토 중 지원서가 있는 기사는 지원자 목록에서 선정하라고.
	 */
	@Override
	@Transactional(readOnly = true)
	public List<AssignableDriverItem> getAssignableDrivers(Long userId, Long shipmentId) {
		DispatchRef ref = requireAssignable(userId, shipmentId);
		Shipment shipment = shipmentRepository.findById(shipmentId)
				.orElseThrow(() -> BusinessException.notFound(ReviewSupport.NOT_FOUND));
		Shipment target = support.previewRow(shipment, LocalDateTime.now(clock));
		List<ShipmentApplication> apps = shipment.getGroupId() == null
				? applicationRepository.findByShipment_ShipmentId(shipmentId)
				: applicationRepository.findByShipment_GroupId(shipment.getGroupId());
		Set<Long> applied = apps.stream().filter(a -> a.getStatus() == ShipmentApplicationStatus.PENDING)
				.map(a -> a.getDriver().getDriverId()).collect(Collectors.toSet());

		// P6 차단 (B5): 보낸 사람과 차단 관계(어느 쪽이 차단했든)인 기사는 후보에서 뺌
		return dispatchRepository.findActiveCompanyDrivers(ref.getSenderCompanyId()).stream()
				.filter(row -> !userBlockService.isBlockedBetween(row.getDriver().getUser().getUserId(),
						ref.getSenderUserId()))
				.map(row -> toItem(row, target, applied)).toList();
	}

	private AssignableDriverItem toItem(CompanyDriverRow row, Shipment target, Set<Long> applied) {
		Driver d = row.getDriver();
		AssignableDriverItem.Check check;
		if (target == null) {
			check = new AssignableDriverItem.Check(false, ReviewSupport.TAKEN, null);
		} else if (applied.contains(d.getDriverId())) {
			check = new AssignableDriverItem.Check(false, APPLIED, null);
		} else {
			EligibilityResult r = eligibilityService.evaluate(d, target, null);
			check = new AssignableDriverItem.Check(r.eligible(), r.blockedReason(),
					r.vehicle().map(Vehicle::getPlateNumber).orElse(null));
		}
		return new AssignableDriverItem(d.getDriverId(), d.getUser().getName(), row.getAffiliationType(), check);
	}

	/** 없는 요청 404 → 권한 403 (외부인 · REQUESTER) → 개인 요청 400. 개인 요청은 requireReviewer 가 보낸 사람만 통과시킴 */
	private DispatchRef requireAssignable(Long userId, Long shipmentId) {
		DispatchRef ref = dispatchRepository.findDispatchRef(shipmentId)
				.orElseThrow(() -> BusinessException.notFound(ReviewSupport.NOT_FOUND));
		support.requireReviewer(userId, Owner.of(ref), OUTSIDER, ROLE_ONLY);
		if (ref.getRequestType() != RequestType.COMPANY) {
			throw BusinessException.badRequest(PERSONAL);
		}
		return ref;
	}
}
