package com.bootcamp.backend.assignment.service;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.dto.OpenShipmentDetail;
import com.bootcamp.backend.assignment.dto.OpenShipmentListItem;
import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentApplication;
import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.assignment.repository.ShipmentApplicationRepository;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.history.service.StatusHistoryService;
import com.bootcamp.backend.request.dto.ShipmentListItem;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.request.repository.ShipmentRepository;
import com.bootcamp.backend.request.repository.ShipmentRepository.GroupCount;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.repository.DriverRepository;
import com.bootcamp.backend.vehicle.entity.OwnerType;
import com.bootcamp.backend.vehicle.entity.Vehicle;
import com.bootcamp.backend.user.service.UserBlockService;

import lombok.RequiredArgsConstructor;

/**
 * 공개 요청 목록 · 상세 · 1차 "바로 수락".
 * P0: 1차 흐름을 ver18 배차(shipment_assignments, 바로 ACCEPTED) 위에서 그대로 동작하게만 옮김.
 * P3-2: 상세 · 수락이 EligibilityService 로 M1(상차 시각) · M2(면허) · M4(건수 · 일정 충돌 · 차량 이중 배차) · 차종 대체 · 리프트를 검사.
 * P3-1: 목록은 M1(상차 전) + 묶음(group_id) 1줄, 상세는 M5(공개 또는 내 배차만, 아니면 404).
 * 남은 것: P3-3~5 가 지원 → 선정 → 배차로 바꿈. P6 차단: 목록은 findOpenRepresentatives, 상세는 hiddenByBlock.
 */
@Service
@Transactional
@RequiredArgsConstructor
public class AcceptServiceImpl implements AcceptService {

	private static final String ALREADY_TAKEN = "이미 다른 기사가 수락한 요청입니다.";
	private static final String DRIVER_ONLY = "기사 회원만 이용할 수 있습니다.";
	private static final String NOT_FOUND = "요청을 찾을 수 없습니다.";
	/** 상세: 내가 배차받아 REQUESTED 가 아닌 운송 (accept() 의 409 는 ALREADY_TAKEN 그대로) */
	private static final String MY_ASSIGNMENT = "내가 배차받은 운송입니다.";
	/** 이 상태의 내 배차는 상세 열람 권한이 아님 (M5) */
	private static final List<AssignmentStatus> NO_ACCESS_ASSIGNMENT = List.of(AssignmentStatus.REJECTED,
			AssignmentStatus.CANCELLED);

	private final ShipmentRepository shipmentRepository;
	private final ShipmentAssignmentRepository assignmentRepository;
	private final ShipmentApplicationRepository applicationRepository;
	private final DriverRepository driverRepository;
	private final EligibilityService eligibilityService;
	private final StatusHistoryService statusHistoryService;
	private final UserBlockService userBlockService;
	private final Clock clock;

	/** sort: latest(최신 등록순, 기본) / fare(운임 높은순, 1차 fee 도 허용) / pickup(상차 빠른순) */
	@Override
	@Transactional(readOnly = true)
	public PageResponse<OpenShipmentListItem> getOpenList(Long viewerUserId, String sort, int page, int size) {
		Sort order = switch (sort == null ? "latest" : sort) {
			case "fare", "fee" -> Sort.by("estimatedFare").descending();
			case "pickup" -> Sort.by("pickupAt").ascending();
			default -> Sort.by("shipmentId").descending();
		};
		LocalDateTime now = LocalDateTime.now(clock);
		// M1 + 묶음 1줄 + P6 차단 (보는 기사 ↔ 화주 차단이면 빠짐, 쿼리 안에서)
		var result = shipmentRepository.findOpenRepresentatives(now, viewerUserId,
				PageRequest.of(Math.max(page, 1) - 1, Math.clamp(size, 1, 50), order));

		Set<UUID> groupIds = result.getContent().stream().map(Shipment::getGroupId).filter(Objects::nonNull)
				.collect(Collectors.toSet());
		Map<UUID, GroupCount> groups = groupIds.isEmpty() ? Map.of()
				: shipmentRepository.countGroups(groupIds, now).stream()
						.collect(Collectors.toMap(GroupCount::getGroupId, Function.identity()));

		return PageResponse.of(result, s -> {
			GroupCount g = s.getGroupId() == null ? null : groups.get(s.getGroupId());
			return new OpenShipmentListItem(ShipmentListItem.of(s, null),
					g == null ? null : Math.toIntExact(g.getTotal()),
					g == null ? null : Math.toIntExact(g.getRemaining()));
		});
	}

	/**
	 * M5: 공개 조건(REQUESTED + 상차 전, 차단 아님) 이거나 내 배차(REJECTED · CANCELLED 제외)가 있는 요청만.
	 * 그 밖에는 없는 번호와 같은 404 (요청이 있는지조차 알려 주지 않음). 기사 아님은 그 전에 403
	 */
	@Override
	@Transactional(readOnly = true)
	public OpenShipmentDetail getOpenDetail(Long userId, Long shipmentId) {
		Driver driver = getDriver(userId);
		Shipment shipment = shipmentRepository.findById(shipmentId)
				.orElseThrow(() -> BusinessException.notFound(NOT_FOUND));
		Access access = access(driver, shipment, LocalDateTime.now(clock));
		if (access == Access.NONE) {
			throw BusinessException.notFound(NOT_FOUND);
		}
		EligibilityResult r = eligibilityService.evaluate(driver, shipment, null);

		boolean open = shipment.getStatus() == ShipmentStatus.REQUESTED;
		boolean canAccept = open && r.eligible();
		String blockedReason = open ? r.blockedReason() : access == Access.MINE ? MY_ASSIGNMENT : ALREADY_TAKEN;

		// P3-3: 이 요청(묶음이면 묶음 전체)에 내 진행 중 지원서가 있으면 공개 요청에서는 그 이유가 우선
		ShipmentApplication myActive = applicationRepository.findMyActive(driver.getDriverId(), shipment)
				.orElse(null);
		boolean canApply = canAccept;
		if (myActive != null && access == Access.OPEN) {
			canApply = false;
			blockedReason = ApplicationServiceImpl.DUPLICATE;
		}
		var eligibility = new OpenShipmentDetail.Eligibility(r.verified(), r.drivable(), r.vehicle().isPresent(),
				r.vehicle().map(Vehicle::getPlateNumber).orElse(null), canAccept, r.licenseValid(),
				r.scheduleConflict(), r.pickupPassed(), blockedReason, canApply);
		return OpenShipmentDetail.of(shipment, eligibility, myActive);
	}

	/**
	 * 1차 "바로 수락" (P3 가 지원 · 선정으로 대체할 때까지 임시)
	 * P3-3 지원(POST /api/requests/{id}/applications)과 같이 남겨 둠: BackendApplicationTests Order 7 이 이 경로로 배차를 만듦.
	 * P3-4(선정) · P3-5(기사 수락)가 ACCEPTED 까지 가는 길을 만들면 이 엔드포인트를 지움.
	 * 1. shipments 행 잠금  2. REQUESTED 인지 (아니면 409)  3. drivers 행 잠금 (순서: 요청 → 기사)
	 * 4. P3-2 수락 조건 검사 (EligibilityService, 첫 실패를 400 / 403 으로) → 쓸 차량
	 * 5. shipment_assignments INSERT(ACCEPTED) + shipments UPDATE(ASSIGNED) + 이력 2행
	 */
	@Override
	public Long accept(Long userId, Long shipmentId) {
		Shipment shipment = shipmentRepository.findByIdForUpdate(shipmentId)
				.orElseThrow(() -> BusinessException.notFound("요청을 찾을 수 없습니다."));

		if (shipment.getStatus() != ShipmentStatus.REQUESTED) {
			throw BusinessException.conflict(ALREADY_TAKEN);
		}

		Driver driver = driverRepository.findByUserIdForUpdateTimeout(userId)
				.orElseThrow(() -> BusinessException.forbidden(DRIVER_ONLY));
		Vehicle vehicle = eligibilityService.assertEligible(driver, shipment, null);

		// 운송 수행 사업체: 회사 명의 차면 그 회사, 본인 차면 기사 본인 사업체(없으면 NULL = 개인). 소속 연결은 P3
		var carrier = vehicle.getOwnerType() == OwnerType.COMPANY ? vehicle.getOwnerCompany()
				: driver.getIndependentBusinessCompany();
		var assignee = new ShipmentAssignment.Assignee(driver, vehicle, carrier, null);

		ShipmentStatus before = shipment.getStatus();
		ShipmentAssignment assignment = assignmentRepository
				.save(ShipmentAssignment.accepted(shipment, assignee, null, driver.getUser()));
		statusHistoryService.recordShipment(shipment, before, userId, null);
		statusHistoryService.recordAssignment(assignment, null, userId, null);
		return assignment.getShipmentAssignmentId();
	}

	/** 상세를 볼 수 있는 이유: OPEN = 공개 조건, MINE = 내 배차, NONE = 404 */
	private enum Access {
		OPEN, MINE, NONE
	}

	/** 공개면 배차 조회 없이 OPEN. 아니면 내 배차(REJECTED · CANCELLED 제외)를 한 번만 조회 */
	private Access access(Driver driver, Shipment shipment, LocalDateTime now) {
		if (shipment.isOpenAt(now) && !hiddenByBlock(driver, shipment)) {
			return Access.OPEN;
		}
		return assignmentRepository.existsByShipment_ShipmentIdAndDriver_DriverIdAndStatusNotIn(
				shipment.getShipmentId(), driver.getDriverId(), NO_ACCESS_ASSIGNMENT) ? Access.MINE : Access.NONE;
	}

	/**
	 * P6 차단 (B5): 이 기사와 요청 화주 사이에 진행 중 차단이 있으면(어느 쪽이 차단했든) true → 공개 요청이라도 상세 404.
	 * 내가 이미 배차받은 운송은 차단과 상관없이 계속 보임 (canView 의 두 번째 조건).
	 * 목록 쪽 차단은 여기가 아니라 ShipmentRepository.findOpenRepresentatives 쿼리 안에서 거름.
	 */
	private boolean hiddenByBlock(Driver driver, Shipment shipment) {
		return userBlockService.isBlockedBetween(driver.getUser().getUserId(), shipment.getSenderUser().getUserId());
	}

	private Driver getDriver(Long userId) {
		return driverRepository.findByUser_UserId(userId)
				.orElseThrow(() -> BusinessException.forbidden(DRIVER_ONLY));
	}
}
