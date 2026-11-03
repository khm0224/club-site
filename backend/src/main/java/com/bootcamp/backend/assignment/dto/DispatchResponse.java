package com.bootcamp.backend.assignment.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.bootcamp.backend.assignment.entity.Dispatch;
import com.bootcamp.backend.assignment.entity.DispatchStatus;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.vehicle.entity.Vehicle;
import com.bootcamp.backend.vehicle.entity.VehicleType;

/** 기사용 운송 정보 (진행 중 화면 · 내 운송 내역) */
public record DispatchResponse(
		Long dispatchId,
		DispatchStatus status,
		LocalDateTime acceptedAt,
		LocalDateTime departedAt,
		LocalDateTime pickedUpAt,
		LocalDateTime completedAt,
		LocalDateTime canceledAt,
		Long shipmentId,
		String companyName,
		String pickupAddress,
		String deliveryAddress,
		String receiverName,
		String receiverPhone,
		String cargoType,
		BigDecimal cargoWeight,
		BigDecimal distanceKm,
		int estimatedFee,
		LocalDateTime pickupAt,
		LocalDateTime deliveryDueAt,
		String memo,
		String plateNumber,
		VehicleType vehicleType,
		BigDecimal tonnage) {

	public static DispatchResponse from(Dispatch d) {
		Shipment s = d.getShipment();
		Vehicle v = d.getVehicle();
		return new DispatchResponse(d.getDispatchId(), d.getStatus(), d.getAcceptedAt(), d.getDepartedAt(),
				d.getPickedUpAt(), d.getCompletedAt(), d.getCanceledAt(),
				s.getShipmentId(), s.getSenderCompany() == null ? null : s.getSenderCompany().getCompanyName(),
				s.getPickupAddress(), s.getDeliveryAddress(), s.getReceiverName(), s.getReceiverPhone(),
				s.getCargoType(), s.getCargoWeight(), s.getDistanceKm(), s.getEstimatedFee(),
				s.getPickupAt(), s.getDeliveryDueAt(), s.getMemo(),
				v == null ? null : v.getPlateNumber(), v == null ? null : v.getVehicleType(),
				v == null ? null : v.getTonnage());
	}
}
