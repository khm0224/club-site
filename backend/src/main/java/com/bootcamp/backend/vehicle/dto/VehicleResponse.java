package com.bootcamp.backend.vehicle.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.bootcamp.backend.vehicle.entity.Vehicle;
import com.bootcamp.backend.vehicle.entity.VehicleStatus;
import com.bootcamp.backend.vehicle.entity.VehicleType;

public record VehicleResponse(Long vehicleId, String plateNumber, VehicleType vehicleType, String vehicleTypeLabel,
		BigDecimal tonnage, VehicleStatus status, LocalDateTime createdAt) {

	public static VehicleResponse from(Vehicle v) {
		return new VehicleResponse(v.getVehicleId(), v.getPlateNumber(), v.getVehicleType(),
				v.getVehicleType().getLabel(), v.getTonnage(), v.getStatus(), v.getCreatedAt());
	}
}
