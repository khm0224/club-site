package com.bootcamp.backend.request.dto;

import java.math.BigDecimal;

import com.bootcamp.backend.vehicle.entity.VehicleType;

import lombok.Getter;
import lombok.NoArgsConstructor;

/** 요금 미리 계산 (등록 폼에서 입력할 때마다 호출) */
@Getter
@NoArgsConstructor
public class EstimateRequest {
	private BigDecimal distanceKm;
	private BigDecimal requiredTonnage;
	private VehicleType requiredVehicleType;
	private String cargoType;
}
