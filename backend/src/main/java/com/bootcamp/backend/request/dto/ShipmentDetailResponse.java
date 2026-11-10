package com.bootcamp.backend.request.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.request.entity.LoadType;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.VehicleProvisionType;
import com.bootcamp.backend.vehicle.entity.Vehicle;
import com.bootcamp.backend.vehicle.entity.VehicleType;
import com.fasterxml.jackson.annotation.JsonUnwrapped;

/** 요청 상세 (화주용). 배차가 있으면 assignment 에 기사 · 차량 · 진행 시각이 들어갑니다. */
public record ShipmentDetailResponse(
		@JsonUnwrapped ShipmentSummary shipment,
		String pickupContactName,
		String pickupContactPhone,
		String deliveryContactName,
		String deliveryContactPhone,
		LoadType loadType,
		VehicleProvisionType vehicleProvisionType,
		boolean requiresDriverLoading,
		boolean vatIncluded,
		BigDecimal agreedFare,
		LocalDateTime deliveryAt,
		AssignmentInfo assignment) {

	/** 배차 정보 (1차 DispatchInfo) */
	public record AssignmentInfo(Long shipmentAssignmentId, AssignmentStatus status, Long driverId, String driverName,
			String driverPhone, String plateNumber, VehicleType vehicleType, BigDecimal tonnage,
			LocalDateTime assignedAt, LocalDateTime acceptedAt, LocalDateTime departedAt, LocalDateTime pickedUpAt,
			LocalDateTime deliveredAt, LocalDateTime endedAt) {

		public static AssignmentInfo from(ShipmentAssignment a) {
			Vehicle v = a.getVehicle();
			return new AssignmentInfo(a.getShipmentAssignmentId(), a.getStatus(), a.getDriver().getDriverId(),
					a.getDriver().getUser().getName(), a.getDriver().getUser().getPhone(),
					v.getPlateNumber(), v.getVehicleType(), v.getTonnage(),
					a.getAssignedAt(), a.getAcceptedAt(), a.getDepartedAt(), a.getPickedUpAt(), a.getDeliveredAt(),
					a.getEndedAt());
		}
	}

	public static ShipmentDetailResponse of(Shipment s, ShipmentAssignment assignment) {
		return new ShipmentDetailResponse(ShipmentSummary.from(s),
				s.getPickupContactName(), s.getPickupContactPhone(),
				s.getDeliveryContactName(), s.getDeliveryContactPhone(),
				s.getLoadType(), s.getVehicleProvisionType(), s.isRequiresDriverLoading(), s.isVatIncluded(),
				s.getAgreedFare(), s.getDeliveryAt(),
				assignment == null ? null : AssignmentInfo.from(assignment));
	}
}
