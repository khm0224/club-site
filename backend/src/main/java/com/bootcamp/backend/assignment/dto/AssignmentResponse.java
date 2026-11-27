package com.bootcamp.backend.assignment.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.request.dto.ShipmentSummary;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.vehicle.entity.Vehicle;
import com.bootcamp.backend.vehicle.entity.VehicleType;
import com.fasterxml.jackson.annotation.JsonUnwrapped;

/**
 * 기사용 운송 정보 (진행 중 화면 · 내 운송 내역). 1차 DispatchResponse.
 * 배차된 운송이라 상 · 하차지 담당자 연락처까지 공개. 요청 칸은 펼쳐서 내보냄 (평평한 JSON).
 */
public record AssignmentResponse(
		Long shipmentAssignmentId,
		AssignmentStatus assignmentStatus,
		LocalDateTime assignedAt,
		LocalDateTime acceptedAt,
		LocalDateTime departedAt,
		LocalDateTime pickedUpAt,
		LocalDateTime deliveredAt,
		LocalDateTime endedAt,
		String cancellationReason,
		@JsonUnwrapped ShipmentSummary shipment,
		String pickupContactName,
		String pickupContactPhone,
		String deliveryContactName,
		String deliveryContactPhone,
		String plateNumber,
		VehicleType vehicleType,
		BigDecimal tonnage) {

	public static AssignmentResponse from(ShipmentAssignment a) {
		Shipment s = a.getShipment();
		Vehicle v = a.getVehicle();
		return new AssignmentResponse(a.getShipmentAssignmentId(), a.getStatus(), a.getAssignedAt(),
				a.getAcceptedAt(), a.getDepartedAt(), a.getPickedUpAt(), a.getDeliveredAt(), a.getEndedAt(),
				a.getCancellationReason(), ShipmentSummary.from(s).forDriver(),
				s.getPickupContactName(), s.getPickupContactPhone(),
				s.getDeliveryContactName(), s.getDeliveryContactPhone(),
				v.getPlateNumber(), v.getVehicleType(), v.getTonnage());
	}
}
