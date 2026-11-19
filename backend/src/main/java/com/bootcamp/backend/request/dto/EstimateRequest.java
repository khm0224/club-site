package com.bootcamp.backend.request.dto;

import java.math.BigDecimal;

import com.bootcamp.backend.request.entity.CargoTemperature;
import com.bootcamp.backend.request.entity.TripType;
import com.bootcamp.backend.vehicle.entity.VehicleType;

import lombok.Getter;
import lombok.NoArgsConstructor;

/** 운임 미리 계산 (등록 화면 · 메인 요금 계산기에서 입력할 때마다 호출). 할증 항목은 P2-3 이 늘림 */
@Getter
@NoArgsConstructor
@com.fasterxml.jackson.annotation.JsonIgnoreProperties(value = {"addresses"})
public class EstimateRequest {
	private BigDecimal distanceKm;
	private BigDecimal requiredTonnage;
	private VehicleType requiredVehicleType;
	private CargoTemperature cargoTemperature;
	private boolean fragile;
	// P4 2단계: 안 보내면 false · 0 · null(편도) → 지금과 같은 금액
	private boolean urgent;
	private int stopCount;
	private TripType tripType;
}
