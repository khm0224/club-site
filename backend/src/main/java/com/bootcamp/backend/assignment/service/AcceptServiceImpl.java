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
import com.bootcamp.backend.assignment.entity.ShipmentApplicationStatus;
import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.assignment.entity.VehicleUsageType;
import com.bootcamp.backend.assignment.repository.ShipmentApplicationRepository;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.recurring.service.RecurringOfferService;
import com.bootcamp.backend.request.dto.ShipmentListItem;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.request.entity.VehicleProvisionType;
import com.bootcamp.backend.request.repository.ShipmentRepository;
import com.bootcamp.backend.request.repository.ShipmentCargoItemRepository;
import com.bootcamp.backend.request.repository.ShipmentStopRepository;
import com.bootcamp.backend.request.repository.ShipmentRepository.GroupCount;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.repository.DriverRepository;
import com.bootcamp.backend.vehicle.entity.Vehicle;
import com.bootcamp.backend.report.service.SanctionService;
import com.bootcamp.backend.user.service.UserBlockService;

import lombok.RequiredArgsConstructor;

/**
 * 기사 공개 요청 목록 · 상세.
 * P3-2: 상세가 EligibilityService 로 M1(상차 시각) · M2(면허) · M4(건수 · 일정 충돌 · 차량 이중 배차) · 차종 대체 · 리프트를 보여줌.
 * P3-1: 목록은 M1(상차 전) + 묶음(group_id) 1줄, 상세는 M5(공개 또는 내 배차만, 아니면 404).
 * 배차는 지원(P3-3) → 선정(P3-4, PENDING) → 기사 수락(P3-5, AssignmentDecisionService)으로만 생김 (1차 바로 수락은 P3-5 에서 없앰).
 * P6 차단: 목록은 findOpenRepresentatives, 상세는 hiddenByBlock.
 * 3차 C1 일시 정지한 화주의 공고: 목록은 같은 쿼리, 상세는 hiddenBySuspension.
 */
@Service
@Transactional
@RequiredArgsConstructor
public class AcceptServiceImpl implements AcceptService {

	private static final String ALREADY_TAKEN = "이미 다른 기사가 수락한 요청입니다.";
	private static final String DRIVER_ONLY = "기사 회원만 이용할 수 있습니다.";
	private static final String NOT_FOUND = "요청을 찾을 수 없습니다.";
	/** 상세: 내가 배차받아 REQUESTED 가 아닌 운송 (남이 배차받았으면 ALREADY_TAKEN) */
	private static final String MY_ASSIGNMENT = "내가 배차받은 운송입니다.";
	/** 이 상태의 내 배차는 상세 열람 권한이 아님 (M5) */
	private static final List<AssignmentStatus> NO_ACCESS_ASSIGNMENT = List.of(AssignmentStatus.REJECTED,
			AssignmentStatus.CANCELLED);

	private final ShipmentRepository shipmentRepository;
	private final ShipmentCargoItemRepository shipmentCargoItemRepository;
	private final ShipmentStopRepository shipmentStopRepository;
	private final ShipmentAssignmentRepository assignmentRepository;
	private final ShipmentApplicationRepository applicationRepository;
	private final DriverRepository driverRepository;
	private final EligibilityService eligibilityService;
	private final UserBlockService userBlockService;
	private final SanctionService sanctionService;
	private final RecurringOfferService recurringOfferService;
	private final Clock clock;
	/** 등록 후 일정 시간(기본 24시간) 기사가 없는 요청을 목록 위쪽(긴급 다음)에 노출하는 기준 */
	private final com.bootcamp.backend.request.service.OpenListSettings openListSettings;
    private final com.bootcamp.backend.vehicle.service.CompanyVehicleReservationService vehicleReservations;

	/** sort: latest(최신 등록순, 기본) / fare(운임 높은순, 1차 fee 도 허용) / pickup(상차 빠른순). 최신순은 1회 끌어올림 시각순, 그 밖의 정렬은 기존 긴급 우선 */
	@Override
	@Transactional(readOnly = true)
	public PageResponse<OpenShipmentListItem> getOpenList(Long viewerUserId, String sort, int page, int size) {
		Sort order = switch (sort == null ? "latest" : sort) {
			case "fare", "fee" -> Sort.by("estimatedFare").descending();
			case "waiting", "urgent" -> Sort.by("pickupAt").ascending().and(Sort.by("requestedAt").ascending()).and(Sort.by("shipmentId").ascending());
			case "pickup" -> Sort.by("pickupAt").ascending();
			default -> Sort.by("shipmentId").descending();
		};
		// 오래 기다림 AND 긴급을 모두 충족한 최초 시각으로 요청당 한 번 끌어올림. 새 등록은 그 뒤에 쌓임.
		boolean latestOrder = sort == null || !Set.of("fare", "fee", "pickup", "waiting", "urgent").contains(sort);
		LocalDateTime now = LocalDateTime.now(clock);
		LocalDateTime boostBefore = openListSettings.boostBefore(now);
		// M1 + 묶음 1줄 + P6 차단 (보는 기사 ↔ 화주 차단이면 빠짐, 쿼리 안에서)
		var result = shipmentRepository.findOpenRepresentatives(now, viewerUserId, now.plusHours(12), boostBefore, "waiting".equals(sort), "urgent".equals(sort), latestOrder, Math.toIntExact(openListSettings.boostAfterMinutes()),
				PageRequest.of(Math.max(page, 1) - 1, Math.clamp(size, 1, 50), order));

		Set<UUID> groupIds = result.getContent().stream().map(Shipment::getGroupId).filter(Objects::nonNull)
				.collect(Collectors.toSet());
		Map<UUID, GroupCount> groups = groupIds.isEmpty() ? Map.of()
				: shipmentRepository.countGroups(groupIds, now).stream()
						.collect(Collectors.toMap(GroupCount::getGroupId, Function.identity()));

		// 대표 공고들의 실제 경유지 수를 페이지 단위로 집계합니다.
		var ids = result.getContent().stream().map(Shipment::getShipmentId).toList();
		Map<Long, Long> stopCounts = ids.isEmpty() ? Map.of()
				: shipmentStopRepository.countByShipmentIds(ids).stream().collect(Collectors.toMap(
						ShipmentStopRepository.StopCount::getShipmentId, ShipmentStopRepository.StopCount::getStopCount));
        var providedVehicles = vehicleReservations.forShipments(ids);
		return PageResponse.of(result, s -> {
			GroupCount g = s.getGroupId() == null ? null : groups.get(s.getGroupId());
			return new OpenShipmentListItem(ShipmentListItem.of(s, null, stopCounts.getOrDefault(s.getShipmentId(), 0L)).forDriver(),
					g == null ? null : Math.toIntExact(g.getTotal()),
					g == null ? null : Math.toIntExact(g.getRemaining()), providedVehicles.get(s.getShipmentId()),
					s.getRequestedAt() != null && !s.getRequestedAt().isAfter(boostBefore));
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
		boolean open = shipment.getStatus() == ShipmentStatus.REQUESTED;
		String blockedReason = open ? null : access == Access.MINE ? MY_ASSIGNMENT : ALREADY_TAKEN;

		// P5-4: 이 행에 정기 우선 제안이 걸려 있으면 다른 기사 · 우선 기사 모두 지원 불가 (우선 기사는 제안 화면에서 수락)
		String offerReason = open ? recurringOfferService.driverBlockReason(shipment, userId) : null;
		if (offerReason != null) {
			blockedReason = offerReason;
		}

		// P3-3: 이 요청(묶음이면 묶음 전체)에 내 진행 중 지원서가 있으면 공개 요청에서는 그 이유가 우선
		ShipmentApplication myActive = applicationRepository.findMyActive(driver.getDriverId(), shipment,
                shipmentRepository.hasDistinctPlans(shipment.getGroupId()))
				.orElse(null);
		if (myActive != null && access == Access.OPEN) {
			blockedReason = ApplicationServiceImpl.DUPLICATE;
		}
        var policy = shipment.getVehicleProvisionType();
        List<VehicleUsageType> usages = policy == VehicleProvisionType.OPTIONAL
                ? List.of(VehicleUsageType.COMPANY_PROVIDED, VehicleUsageType.DRIVER_PROVIDED)
                : policy == VehicleProvisionType.COMPANY_PROVIDED ? List.of(VehicleUsageType.COMPANY_PROVIDED)
                : policy == VehicleProvisionType.DRIVER_PROVIDED ? List.of(VehicleUsageType.DRIVER_PROVIDED) : List.of();
        var options = new java.util.ArrayList<OpenShipmentDetail.VehicleOption>();
        for (var usage : usages) {
            Long selectedVehicleId = myActive != null && myActive.getVehicleUsageType() == usage && myActive.getVehicle() != null
                    ? myActive.getVehicle().getVehicleId() : null;
            var result = eligibilityService.evaluate(driver, shipment, selectedVehicleId, usage);
            var vehicle = result.vehicle().orElse(null);
            options.add(new OpenShipmentDetail.VehicleOption(usage, vehicle == null ? null : vehicle.getVehicleId(),
                    vehicle == null ? null : vehicle.getPlateNumber(), vehicle == null ? null : vehicle.getVehicleType(),
                    vehicle == null ? null : vehicle.getTonnage(), eligibility(result, open, blockedReason)));
        }
        // Keep the original aggregate for older clients; new clients use the selected option's checks.
        var preferred = options.stream().filter(o -> myActive != null && o.vehicleUsageType() == myActive.getVehicleUsageType())
                .findFirst().or(() -> options.stream().filter(o -> o.eligibility().hasSuitableVehicle()).findFirst())
                .orElse(options.isEmpty() ? null : options.getFirst());
        var eligibility = preferred == null
                ? eligibility(eligibilityService.evaluate(driver, shipment, null), open, blockedReason)
                : preferred.eligibility();
		// 권한 확인 후 경로·배정 화물만 조회합니다. 다른 차량의 상세나 담당자는 공개하지 않습니다.
        var members = shipment.getGroupId() == null ? List.of(shipment)
                : shipmentRepository.findByGroupIdAndSenderUser_UserIdOrderByShipmentIdAsc(
                        shipment.getGroupId(), shipment.getSenderUser().getUserId());
        long total = members.stream().filter(s -> s.getStatus() != ShipmentStatus.CANCELLED).count();
        long remaining = members.stream().filter(s -> s.getStatus() == ShipmentStatus.REQUESTED
                && s.getPickupAt().isAfter(LocalDateTime.now(clock))).count();
        long confirmed = assignmentRepository.findByShipment_ShipmentIdInAndStatusNotIn(
                members.stream().map(Shipment::getShipmentId).toList(), ShipmentAssignment.CLOSED_WITHOUT_RUN)
                .stream().filter(a -> a.getAcceptedAt() != null)
                .map(a -> a.getShipment().getShipmentId()).distinct().count();
        return OpenShipmentDetail.withPlan(shipment, eligibility, myActive, selectedAssignment(myActive),
                shipmentStopRepository.findByShipment_ShipmentIdOrderBySeqAsc(shipmentId),
                shipmentCargoItemRepository.findByShipment_ShipmentIdOrderByCargoItemIdAsc(shipmentId),
                total, confirmed, remaining,vehicleReservations.forShipment(shipmentId).orElse(null),options);
	}

    private OpenShipmentDetail.Eligibility eligibility(EligibilityResult r, boolean open, String override) {
        return new OpenShipmentDetail.Eligibility(r.verified(), r.drivable(), r.vehicle().isPresent(),
                r.vehicle().map(Vehicle::getPlateNumber).orElse(null), r.licenseValid(), r.scheduleConflict(),
                r.pickupPassed(), override == null ? r.blockedReason() : override, open && override == null && r.eligible());
    }

	/** P3-5: 선정된 내 지원서로 만든 배차 (REJECTED · CANCELLED 제외) → 상세에서 수락 · 거절할 배차 번호 · 상태 */
	private ShipmentAssignment selectedAssignment(ShipmentApplication myActive) {
		if (myActive == null || myActive.getStatus() != ShipmentApplicationStatus.SELECTED) {
			return null;
		}
		return assignmentRepository.findByShipmentApplication_ShipmentApplicationIdInAndStatusNotIn(
				List.of(myActive.getShipmentApplicationId()), ShipmentAssignment.CLOSED_WITHOUT_RUN).stream()
				.findFirst().orElse(null);
	}

	/** 상세를 볼 수 있는 이유: OPEN = 공개 조건, MINE = 내 배차, NONE = 404 */
	private enum Access {
		OPEN, MINE, NONE
	}

	/** 공개면 배차 조회 없이 OPEN. 아니면 내 배차(REJECTED · CANCELLED 제외)를 한 번만 조회 */
	private Access access(Driver driver, Shipment shipment, LocalDateTime now) {
		if (shipment.isOpenAt(now) && !hiddenByBlock(driver, shipment) && !hiddenBySuspension(shipment)) {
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

	/**
	 * 3차 C1 일시 정지: 요청 화주가 지금 일시 정지 중이면 공개 요청이라도 상세 404 (목록은 findOpenRepresentatives 쿼리에서 뺌).
	 * 이미 배차받은 기사는 영향 없음 (access 의 MINE)
	 */
	private boolean hiddenBySuspension(Shipment shipment) {
		return sanctionService.activeSuspension(shipment.getSenderUser().getUserId()).isPresent();
	}

	private Driver getDriver(Long userId) {
		return driverRepository.findByUser_UserId(userId)
				.orElseThrow(() -> BusinessException.forbidden(DRIVER_ONLY));
	}
}
