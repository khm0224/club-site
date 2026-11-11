package com.bootcamp.backend.assignment.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.bootcamp.backend.assignment.entity.ShipmentApplication;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.vehicle.entity.VehicleType;
import com.fasterxml.jackson.annotation.JsonUnwrapped;

/** P3-3 내 지원 목록 한 줄: 지원서 칸(평평하게) + 요청 요약(shipment) */
public record MyApplicationItem(
		@JsonUnwrapped ApplicationResponse application,
		ShipmentBrief shipment) {

	public record ShipmentBrief(Long shipmentId, String title, String pickupSido, String pickupSigungu,
			String deliverySido, String deliverySigungu, LocalDateTime pickupAt, BigDecimal estimatedFare,
			VehicleType requiredVehicleType, BigDecimal requiredTonnage) {
	}

	public static MyApplicationItem from(ShipmentApplication a) {
		Shipment s = a.getShipment();
		return new MyApplicationItem(ApplicationResponse.from(a),
				new ShipmentBrief(s.getShipmentId(), s.getTitle(), s.getPickupSido(), s.getPickupSigungu(),
						s.getDeliverySido(), s.getDeliverySigungu(), s.getPickupAt(), s.getEstimatedFare(),
						s.getRequiredVehicleType(), s.getRequiredTonnage()));
	}
}
