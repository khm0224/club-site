package com.bootcamp.backend.assignment.dto;

import java.time.LocalDateTime;

import com.bootcamp.backend.assignment.entity.ShipmentApplication;
import com.bootcamp.backend.assignment.entity.ShipmentApplicationStatus;
import com.bootcamp.backend.vehicle.entity.Vehicle;

/**
 * 지원서 한 건 (P3-3 지원 · 철회 응답, 내 지원 목록의 앞부분, P3-4 지원자 목록 · 선정 · 거절).
 * rejectionReason · reviewedAt = 화주가 거절(직접 · 자동)하거나 선정한 결과 (P3-4)
 */
public record ApplicationResponse(
		Long shipmentApplicationId,
		Long shipmentId,
		ShipmentApplicationStatus status,
		String statusLabel,
		Long vehicleId,
		String plateNumber,
		String message,
		LocalDateTime appliedAt,
		LocalDateTime withdrawnAt,
		String rejectionReason,
		LocalDateTime reviewedAt,
        com.bootcamp.backend.assignment.entity.VehicleUsageType vehicleUsageType) {

	public static ApplicationResponse from(ShipmentApplication a) {
		Vehicle v = a.getVehicle();
		return new ApplicationResponse(a.getShipmentApplicationId(), a.getShipment().getShipmentId(), a.getStatus(),
				a.getStatus().getLabel(), v == null ? null : v.getVehicleId(), v == null ? null : v.getPlateNumber(),
				a.getMessage(), a.getAppliedAt(), a.getWithdrawnAt(), a.getRejectionReason(), a.getReviewedAt(),a.getVehicleUsageType());
	}
}
