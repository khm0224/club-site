package com.bootcamp.backend.assignment.service;

import java.time.LocalDateTime;
import java.util.Optional;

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
import com.bootcamp.backend.recurring.entity.RecurringShipmentOffer;
import com.bootcamp.backend.recurring.service.RecurringOfferService;
import com.bootcamp.backend.request.dto.ShipmentListItem;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.request.repository.ShipmentRepository;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.repository.DriverRepository;
import com.bootcamp.backend.vehicle.entity.OwnerType;
import com.bootcamp.backend.vehicle.entity.Vehicle;
import com.bootcamp.backend.vehicle.repository.VehicleRepository;

import lombok.RequiredArgsConstructor;

/**
 * 공개 요청 목록 · 상세 · 1차 "바로 수락".
 * P0: 1차 흐름을 ver18 배차(shipment_assignments, 바로 ACCEPTED) 위에서 그대로 동작하게만 옮김.
 * P3 가 지원 → 선정 → 배차로 바꾸고, M1(상차 시각) · M2(면허) · M4(일정 충돌) · M5(상세 404) · 차종 대체 · 리프트 검사를 붙임.
 */
@Service
@Transactional
@RequiredArgsConstructor
public class AcceptServiceImpl implements AcceptService {

	private final ShipmentRepository shipmentRepository;
	private final ShipmentAssignmentRepository assignmentRepository;
	private final DriverRepository driverRepository;
	private final VehicleRepository vehicleRepository;
	private final StatusHistoryService statusHistoryService;
	private final RecurringOfferService recurringOfferService;

	/** sort: latest(최신 등록순, 기본) / fare(운임 높은순, 1차 fee 도 허용) / pickup(상차 빠른순) */
	@Override
	@Transactional(readOnly = true)
	public PageResponse<ShipmentListItem> getOpenList(String sort, int page, int size) {
		Sort order = switch (sort == null ? "latest" : sort) {
			case "fare", "fee" -> Sort.by("estimatedFare").descending();
			case "pickup" -> Sort.by("pickupAt").ascending();
			default -> Sort.by("shipmentId").descending();
		};
		// P5-4: 정기 운송 우선 기사에게 제안 중인 요청은 제안이 끝날 때까지 공개 목록에서 뺌
		var result = shipmentRepository.findOpen(LocalDateTime.now(),
				PageRequest.of(Math.max(page, 1) - 1, Math.clamp(size, 1, 50), order));
		return PageResponse.of(result, s -> ShipmentListItem.of(s, null));
	}

	@Override
	@Transactional(readOnly = true)
	public OpenShipmentDetail getOpenDetail(Long userId, Long shipmentId) {
		Shipment shipment = shipmentRepository.findById(shipmentId)
				.orElseThrow(() -> BusinessException.notFound("요청을 찾을 수 없습니다."));
		Driver driver = getDriver(userId);
		Optional<Vehicle> vehicle = findSuitableVehicle(userId, shipment);

		boolean canAccept = shipment.getStatus() == ShipmentStatus.REQUESTED && driver.isApproved()
				&& driver.isDrivable() && vehicle.isPresent() && !recurringOfferService.isBlockedFor(shipment, driver);
		var eligibility = new OpenShipmentDetail.Eligibility(driver.isApproved(), driver.isDrivable(),
				vehicle.isPresent(), vehicle.map(Vehicle::getPlateNumber).orElse(null), canAccept);
		return OpenShipmentDetail.of(shipment, eligibility);
	}

	/**
	 * 1차 "바로 수락" (P3 가 지원 · 선정으로 대체할 때까지 임시)
	 * 1. shipments 행 잠금  2. REQUESTED 인지 (아니면 409)
	 * 3. 기사 인증 승인인지 (아니면 403) · 배차 가능 상태인지 (아니면 400)
	 * 4. 조건에 맞는 승인된 운행 가능 차량이 있는지 (없으면 400)
	 * 5. shipment_assignments INSERT(ACCEPTED) + shipments UPDATE(ASSIGNED) + 이력 2행
	 */
	@Override
	public Long accept(Long userId, Long shipmentId) {
		Shipment shipment = shipmentRepository.findByIdForUpdate(shipmentId)
				.orElseThrow(() -> BusinessException.notFound("요청을 찾을 수 없습니다."));

		if (shipment.getStatus() != ShipmentStatus.REQUESTED) {
			throw BusinessException.conflict("이미 다른 기사가 수락한 요청입니다.");
		}

		Driver driver = getDriver(userId);
		// P5-4: 정기 운송 우선 제안이 걸려 있으면 그 기사만 수락 (다른 기사는 409, 기한이 지났으면 일반 요청으로)
		RecurringShipmentOffer offer = recurringOfferService.checkBeforeAccept(shipment, driver);
		if (!driver.isApproved()) {
			throw BusinessException.forbidden("기사 인증을 완료해야 요청을 수락할 수 있습니다.");
		}
		if (!driver.isDrivable()) {
			throw BusinessException.badRequest("배차 가능 상태를 켜야 수락할 수 있습니다.");
		}

		Vehicle vehicle = findSuitableVehicle(userId, shipment)
				.orElseThrow(() -> BusinessException.badRequest("요청 조건에 맞는 승인된 운행 가능 차량이 없습니다."));

		// 운송 수행 사업체: 회사 명의 차면 그 회사, 본인 차면 기사 본인 사업체(없으면 NULL = 개인). 소속 연결은 P3
		var carrier = vehicle.getOwnerType() == OwnerType.COMPANY ? vehicle.getOwnerCompany()
				: driver.getIndependentBusinessCompany();
		var assignee = new ShipmentAssignment.Assignee(driver, vehicle, carrier, null);

		ShipmentStatus before = shipment.getStatus();
		ShipmentAssignment assignment = assignmentRepository
				.save(ShipmentAssignment.accepted(shipment, assignee, null, driver.getUser()));
		statusHistoryService.recordShipment(shipment, before, userId, null);
		statusHistoryService.recordAssignment(assignment, null, userId, null);
		if (offer != null) {
			recurringOfferService.markAccepted(offer, assignment); // P5-4: 같은 트랜잭션에서 제안을 수락으로 닫음
		}
		return assignment.getShipmentAssignmentId();
	}

	private Driver getDriver(Long userId) {
		return driverRepository.findByUser_UserId(userId)
				.orElseThrow(() -> BusinessException.forbidden("기사 회원만 이용할 수 있습니다."));
	}

	/** 내 명의 차 + 나에게 배정된 회사 차 중 승인된(APPROVED) 차만 */
	private Optional<Vehicle> findSuitableVehicle(Long userId, Shipment shipment) {
		return vehicleRepository.findUsableByUserId(userId).stream()
				.filter(Vehicle::isApproved)
				.filter(v -> v.canCarry(shipment.getRequiredVehicleType(), shipment.getRequiredTonnage()))
				.findFirst();
	}
}
