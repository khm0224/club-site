package com.bootcamp.backend.request.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.bootcamp.backend.assignment.entity.Dispatch;
import com.bootcamp.backend.assignment.entity.DispatchStatus;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.vehicle.entity.Vehicle;
import com.bootcamp.backend.vehicle.entity.VehicleType;

/** 요청 상세 (회사용). 배차가 있으면 dispatch 에 기사 · 차량 · 진행 시각이 들어갑니다. */
public record ShipmentDetailResponse(
		Long shipmentId,
		String pickupAddress,
		String deliveryAddress,
		String receiverName,
		String receiverPhone,
		String cargoType,
		BigDecimal cargoWeight,
		VehicleType requiredVehicleType,
		BigDecimal requiredTonnage,
		BigDecimal distanceKm,
		int estimatedFee,
		LocalDateTime pickupAt,
		LocalDateTime deliveryDueAt,
		String memo,
		ShipmentStatus status,
		LocalDateTime requestedAt,
		DispatchInfo dispatch) {

	public record DispatchInfo(Long dispatchId, DispatchStatus status, String driverName, String driverPhone,
			String plateNumber, VehicleType vehicleType, BigDecimal tonnage, LocalDateTime acceptedAt,
			LocalDateTime departedAt, LocalDateTime pickedUpAt, LocalDateTime completedAt) {

		public static DispatchInfo from(Dispatch d) {
			Vehicle v = d.getVehicle();
			return new DispatchInfo(d.getDispatchId(), d.getStatus(),
					d.getDriver().getUser().getName(), d.getDriver().getUser().getPhone(),
					v == null ? null : v.getPlateNumber(), v == null ? null : v.getVehicleType(),
					v == null ? null : v.getTonnage(),
					d.getAcceptedAt(), d.getDepartedAt(), d.getPickedUpAt(), d.getCompletedAt());
		}
	}

	public static ShipmentDetailResponse of(Shipment s, Dispatch dispatch) {
		return new ShipmentDetailResponse(s.getShipmentId(), s.getPickupAddress(), s.getDeliveryAddress(),
				s.getReceiverName(), s.getReceiverPhone(), s.getCargoType(), s.getCargoWeight(),
				s.getRequiredVehicleType(), s.getRequiredTonnage(), s.getDistanceKm(), s.getEstimatedFee(),
				s.getPickupAt(), s.getDeliveryDueAt(), s.getMemo(), s.getStatus(), s.getRequestedAt(),
				dispatch == null ? null : DispatchInfo.from(dispatch));
	}
}
