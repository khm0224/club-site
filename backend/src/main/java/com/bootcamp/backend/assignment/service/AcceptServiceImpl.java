package com.bootcamp.backend.assignment.service;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.dto.OpenShipmentDetail;
import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.history.service.StatusHistoryService;
import com.bootcamp.backend.request.dto.ShipmentListItem;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.request.repository.ShipmentRepository;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.repository.DriverRepository;
import com.bootcamp.backend.vehicle.entity.OwnerType;
import com.bootcamp.backend.vehicle.entity.Vehicle;

import lombok.RequiredArgsConstructor;

/**
 * 공개 요청 목록 · 상세 · 1차 "바로 수락".
 * P0: 1차 흐름을 ver18 배차(shipment_assignments, 바로 ACCEPTED) 위에서 그대로 동작하게만 옮김.
 * P3-2: 상세 · 수락이 EligibilityService 로 M1(상차 시각) · M2(면허) · M4(건수 · 일정 충돌 · 차량 이중 배차) · 차종 대체 · 리프트를 검사.
 * 남은 것: P3-3~5 가 지원 → 선정 → 배차로 바꾸고, M5(상세 404) · 목록에서 상차 시각 지난 요청 숨김.
 */
@Service
@Transactional
@RequiredArgsConstructor
public class AcceptServiceImpl implements AcceptService {

	private static final String ALREADY_TAKEN = "이미 다른 기사가 수락한 요청입니다.";
	private static final String DRIVER_ONLY = "기사 회원만 이용할 수 있습니다.";

	private final ShipmentRepository shipmentRepository;
	private final ShipmentAssignmentRepository assignmentRepository;
	private final DriverRepository driverRepository;
	private final EligibilityService eligibilityService;
	private final StatusHistoryService statusHistoryService;

	/** sort: latest(최신 등록순, 기본) / fare(운임 높은순, 1차 fee 도 허용) / pickup(상차 빠른순) */
	@Override
	@Transactional(readOnly = true)
	public PageResponse<ShipmentListItem> getOpenList(String sort, int page, int size) {
		Sort order = switch (sort == null ? "latest" : sort) {
			case "fare", "fee" -> Sort.by("estimatedFare").descending();
			case "pickup" -> Sort.by("pickupAt").ascending();
			default -> Sort.by("shipmentId").descending();
		};
		var result = shipmentRepository.findByStatus(ShipmentStatus.REQUESTED,
				PageRequest.of(Math.max(page, 1) - 1, Math.clamp(size, 1, 50), order));
		return PageResponse.of(result, s -> ShipmentListItem.of(s, null));
	}

	@Override
	@Transactional(readOnly = true)
	public OpenShipmentDetail getOpenDetail(Long userId, Long shipmentId) {
		Shipment shipment = shipmentRepository.findById(shipmentId)
				.orElseThrow(() -> BusinessException.notFound("요청을 찾을 수 없습니다."));
		Driver driver = getDriver(userId);
		EligibilityResult r = eligibilityService.evaluate(driver, shipment, null);

		boolean open = shipment.getStatus() == ShipmentStatus.REQUESTED;
		boolean canAccept = open && r.eligible();
		String blockedReason = open ? r.blockedReason() : ALREADY_TAKEN;
		var eligibility = new OpenShipmentDetail.Eligibility(r.verified(), r.drivable(), r.vehicle().isPresent(),
				r.vehicle().map(Vehicle::getPlateNumber).orElse(null), canAccept, r.licenseValid(),
				r.scheduleConflict(), r.pickupPassed(), blockedReason, canAccept);
		return OpenShipmentDetail.of(shipment, eligibility);
	}

	/**
	 * 1차 "바로 수락" (P3 가 지원 · 선정으로 대체할 때까지 임시)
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

	private Driver getDriver(Long userId) {
		return driverRepository.findByUser_UserId(userId)
				.orElseThrow(() -> BusinessException.forbidden(DRIVER_ONLY));
	}
}
