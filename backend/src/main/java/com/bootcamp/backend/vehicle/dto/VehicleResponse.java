package com.bootcamp.backend.vehicle.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.bootcamp.backend.common.entity.VerificationStatus;
import com.bootcamp.backend.vehicle.entity.OwnerType;
import com.bootcamp.backend.vehicle.entity.Vehicle;
import com.bootcamp.backend.vehicle.entity.VehicleStatus;
import com.bootcamp.backend.vehicle.entity.VehicleType;

/** 차량 (로드맵 6-5). ownerType USER = 내 명의, COMPANY = 운송사 명의 (ownerCompanyName) */
public record VehicleResponse(Long vehicleId, String plateNumber, VehicleType vehicleType, String vehicleTypeLabel,
		BigDecimal tonnage, VehicleStatus status, LocalDateTime createdAt, OwnerType ownerType,
		String ownerCompanyName, VerificationStatus verificationStatus, LocalDateTime verifiedAt) {

	public static VehicleResponse from(Vehicle v) {
		return new VehicleResponse(v.getVehicleId(), v.getPlateNumber(), v.getVehicleType(),
				v.getVehicleType().getLabel(), v.getTonnage(), v.getStatus(), v.getCreatedAt(), v.getOwnerType(),
				v.getOwnerCompany() == null ? null : v.getOwnerCompany().getCompanyName(), v.getVerificationStatus(),
				v.getVerifiedAt());
	}
}
