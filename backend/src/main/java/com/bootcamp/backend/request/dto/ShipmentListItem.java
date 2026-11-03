package com.bootcamp.backend.request.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.vehicle.entity.VehicleType;

/** 목록 한 줄 (회사 내 요청 목록 · 기사 공개 목록 공통) */
public record ShipmentListItem(
		Long shipmentId,
		String pickupAddress,
		String deliveryAddress,
		String cargoType,
		BigDecimal cargoWeight,
		VehicleType requiredVehicleType,
		BigDecimal requiredTonnage,
		BigDecimal distanceKm,
		int estimatedFee,
		LocalDateTime pickupAt,
		ShipmentStatus status,
		String companyName,
		String driverName,
		LocalDateTime requestedAt) {

	public static ShipmentListItem of(Shipment s, String driverName) {
		return new ShipmentListItem(s.getShipmentId(), s.getPickupAddress(), s.getDeliveryAddress(),
				s.getCargoType(), s.getCargoWeight(), s.getRequiredVehicleType(), s.getRequiredTonnage(),
				s.getDistanceKm(), s.getEstimatedFee(), s.getPickupAt(), s.getStatus(),
				s.getSenderCompany() == null ? null : s.getSenderCompany().getCompanyName(),
				driverName, s.getRequestedAt());
	}
}
