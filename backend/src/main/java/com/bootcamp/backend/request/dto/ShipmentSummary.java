package com.bootcamp.backend.request.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

import com.bootcamp.backend.request.entity.CargoTemperature;
import com.bootcamp.backend.request.entity.CargoType;
import com.bootcamp.backend.request.entity.PackagingType;
import com.bootcamp.backend.request.entity.PaymentMethod;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.request.entity.TripType;
import com.bootcamp.backend.vehicle.entity.VehicleType;

/**
 * 요청의 공개 가능한 칸 묶음 (화주 목록 · 상세, 기사 공개 목록 · 상세, 기사 내 운송이 같이 씀).
 * 응답 DTO 에서 @JsonUnwrapped 로 펼쳐서 내보내므로 JSON 은 1차처럼 평평한 모양.
 * 연락처(담당자 이름 · 전화)는 넣지 않음 → 배차 전 기사에게 비공개 (7번 "이미 잘 되어 있는 것")
 */
public record ShipmentSummary(
		Long shipmentId,
		String title,
		UUID groupId,
		TripType tripType,
		String pickupAddress,
		String pickupDetailAddress,
		String pickupSido,
		String pickupSigungu,
		String deliveryAddress,
		String deliveryDetailAddress,
		String deliverySido,
		String deliverySigungu,
		CargoType cargoType,
		String cargoDescription,
		PackagingType cargoPackagingType,
		int cargoQuantity,
		BigDecimal cargoWeightKg,
		CargoTemperature cargoTemperature,
		boolean fragile,
		boolean nonStackable,
		boolean keepDry,
		VehicleType requiredVehicleType,
		BigDecimal requiredTonnage,
		boolean requiresLift,
		BigDecimal distanceKm,
		BigDecimal estimatedFare,
		PaymentMethod paymentMethod,
		/** fee 브랜치: 수금 상태 (선불 입금 대기면 목록 · 상세에 "입금 대기") */
		com.bootcamp.backend.request.entity.PaymentStatus paymentStatus,
		boolean urgent,
        boolean urgentSurcharge,
		LocalDateTime pickupAt,
		LocalDateTime deliveryDueAt,
		String pickupMemo,
		String deliveryMemo,
		String notes,
		ShipmentStatus status,
		LocalDateTime requestedAt,
		String companyName) {

	public static ShipmentSummary from(Shipment s) {
        return from(s, LocalDateTime.now(java.time.ZoneId.of("Asia/Seoul")));
    }

    public static ShipmentSummary from(Shipment s, LocalDateTime now) {
		return new ShipmentSummary(s.getShipmentId(), s.getTitle(), s.getGroupId(), s.getTripType(),
				s.getPickupAddress(), s.getPickupDetailAddress(), s.getPickupSido(), s.getPickupSigungu(),
				s.getDeliveryAddress(), s.getDeliveryDetailAddress(), s.getDeliverySido(), s.getDeliverySigungu(),
				s.getCargoType(), s.getCargoDescription(), s.getCargoPackagingType(), s.getCargoQuantity(),
				s.getCargoWeightKg(), s.getCargoTemperature(), s.isFragile(), s.isNonStackable(), s.isKeepDry(),
				s.getRequiredVehicleType(), s.getRequiredTonnage(), s.isRequiresLift(), s.getDistanceKm(),
				s.getEstimatedFare(), s.getPaymentMethod(), s.getPaymentStatus(), s.isUrgent() || (s.getStatus() == ShipmentStatus.REQUESTED
                    && com.bootcamp.backend.request.service.RecruitmentPolicy.urgent(s.getPickupAt(), now)),
                s.isUrgent(), s.getPickupAt(), s.getDeliveryDueAt(),
				s.getPickupMemo(), s.getDeliveryMemo(), s.getNotes(), s.getStatus(), s.getRequestedAt(),
				s.getSenderCompany() == null ? null : s.getSenderCompany().getCompanyName());
	}

	/**
	 * 기사에게 보낼 모양 (fee 브랜치): 운송비 칸을 운임 대신 "기사가 받는 돈"(운임 - 수수료)으로.
	 * 기사는 수수료가 붙은 금액을 볼 일이 없음 → 받을 돈과 화면 금액이 늘 같음
	 */
	public ShipmentSummary forDriver() {
		return new ShipmentSummary(shipmentId, title, groupId, tripType, pickupAddress, pickupDetailAddress, pickupSido,
				pickupSigungu, deliveryAddress, deliveryDetailAddress, deliverySido, deliverySigungu, cargoType,
				cargoDescription, cargoPackagingType, cargoQuantity, cargoWeightKg, cargoTemperature, fragile,
				nonStackable, keepDry, requiredVehicleType, requiredTonnage, requiresLift, distanceKm,
				com.bootcamp.backend.common.policy.FeePolicy.driverPay(estimatedFare), paymentMethod, paymentStatus, urgent,
				urgentSurcharge, pickupAt, deliveryDueAt, pickupMemo, deliveryMemo, notes, status, requestedAt,
				companyName);
	}
}
