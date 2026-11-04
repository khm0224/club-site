package com.bootcamp.backend.assignment.service;

import java.util.Optional;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.dto.OpenShipmentDetail;
import com.bootcamp.backend.assignment.entity.Dispatch;
import com.bootcamp.backend.assignment.repository.DispatchRepository;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.request.dto.ShipmentListItem;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.request.repository.ShipmentRepository;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.repository.DriverRepository;
import com.bootcamp.backend.vehicle.entity.Vehicle;
import com.bootcamp.backend.vehicle.repository.VehicleRepository;

import lombok.RequiredArgsConstructor;

@Service
@Transactional
@RequiredArgsConstructor
public class AcceptServiceImpl implements AcceptService {

	private final ShipmentRepository shipmentRepository;
	private final DispatchRepository dispatchRepository;
	private final DriverRepository driverRepository;
	private final VehicleRepository vehicleRepository;

	/** sort: latest(최신 등록순, 기본) / fee(요금 높은순) / pickup(상차 빠른순) */
	@Override
	@Transactional(readOnly = true)
	public PageResponse<ShipmentListItem> getOpenList(String sort, int page, int size) {
		Sort order = switch (sort == null ? "latest" : sort) {
			case "fee" -> Sort.by("estimatedFee").descending();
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
		Optional<Vehicle> vehicle = findSuitableVehicle(userId, shipment);

		boolean canAccept = shipment.getStatus() == ShipmentStatus.REQUESTED && driver.isApproved()
				&& driver.isDrivable() && vehicle.isPresent();
		var eligibility = new OpenShipmentDetail.Eligibility(driver.isApproved(), driver.isDrivable(),
				vehicle.isPresent(), vehicle.map(Vehicle::getPlateNumber).orElse(null), canAccept);
		return OpenShipmentDetail.of(shipment, eligibility);
	}

	/**
	 * 수락 (DB.md 5장 ④ 검사 순서)
	 * 1. shipments 행 잠금  2. REQUESTED 인지 (아니면 409)
	 * 3. 기사 인증 승인인지 (아니면 403) · 배차 가능 상태인지 (아니면 400)
	 * 4. 조건에 맞는 승인된 운행 가능 차량이 있는지 (없으면 400)
	 * 5. dispatches INSERT(ASSIGNED) + shipments UPDATE(ASSIGNED)
	 */
	@Override
	public Long accept(Long userId, Long shipmentId) {
		Shipment shipment = shipmentRepository.findByIdForUpdate(shipmentId)
				.orElseThrow(() -> BusinessException.notFound("요청을 찾을 수 없습니다."));

		if (shipment.getStatus() != ShipmentStatus.REQUESTED) {
			throw BusinessException.conflict("이미 다른 기사가 수락한 요청입니다.");
		}

		Driver driver = getDriver(userId);
		if (!driver.isApproved()) {
			throw BusinessException.forbidden("기사 인증을 완료해야 요청을 수락할 수 있습니다.");
		}
		if (!driver.isDrivable()) {
			throw BusinessException.badRequest("배차 가능 상태를 켜야 수락할 수 있습니다.");
		}

		Vehicle vehicle = findSuitableVehicle(userId, shipment)
				.orElseThrow(() -> BusinessException.badRequest("요청 조건에 맞는 승인된 운행 가능 차량이 없습니다."));

		return dispatchRepository.save(Dispatch.accept(shipment, driver, vehicle)).getDispatchId();
	}

	private Driver getDriver(Long userId) {
		return driverRepository.findByUser_UserId(userId)
				.orElseThrow(() -> BusinessException.forbidden("기사 회원만 이용할 수 있습니다."));
	}

	/** 내 명의 차 + 나에게 배정된 회사 차 중 승인된(APPROVED) 차만 (로드맵 3-5 ①) */
	private Optional<Vehicle> findSuitableVehicle(Long userId, Shipment shipment) {
		return vehicleRepository.findUsableByUserId(userId).stream()
				.filter(Vehicle::isApproved)
				.filter(v -> v.canCarry(shipment.getRequiredVehicleType(), shipment.getRequiredTonnage()))
				.findFirst();
	}
}
