package com.bootcamp.backend.assignment.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.vehicle.entity.VehicleType;

/**
 * 기사용 공개 요청 상세.
 * 받는 분 연락처는 수락 후(내 운송)에만 보여줍니다.
 * eligibility 는 "지금 내가 수락할 수 있는지" 화면에 미리 보여주기 위한 값입니다.
 */
public record OpenShipmentDetail(
		Long shipmentId,
		String companyName,
		String pickupAddress,
		String deliveryAddress,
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
		Eligibility eligibility) {

	/**
	 * verified = 기사 인증 승인, hasSuitableVehicle = 조건에 맞는 승인된 차 있음.
	 * canAccept = 공개 상태 + verified + drivable + hasSuitableVehicle (로드맵 8단계)
	 */
	public record Eligibility(boolean verified, boolean drivable, boolean hasSuitableVehicle,
			String suitablePlateNumber, boolean canAccept) {
	}

	public static OpenShipmentDetail of(Shipment s, Eligibility eligibility) {
		return new OpenShipmentDetail(s.getShipmentId(),
				s.getSenderCompany() == null ? null : s.getSenderCompany().getCompanyName(),
				s.getPickupAddress(), s.getDeliveryAddress(), s.getCargoType(), s.getCargoWeight(),
				s.getRequiredVehicleType(), s.getRequiredTonnage(), s.getDistanceKm(), s.getEstimatedFee(),
				s.getPickupAt(), s.getDeliveryDueAt(), s.getMemo(), s.getStatus(), eligibility);
	}
}
