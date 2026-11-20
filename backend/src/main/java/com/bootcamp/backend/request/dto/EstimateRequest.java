package com.bootcamp.backend.request.dto;

import java.math.BigDecimal;

import com.bootcamp.backend.request.entity.CargoTemperature;
import com.bootcamp.backend.request.entity.TripType;
import com.bootcamp.backend.vehicle.entity.VehicleType;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** 운임 미리 계산 (등록 화면 · 메인 요금 계산기에서 입력할 때마다 호출). 할증 항목은 P2-3 이 늘림 */
@Getter
@NoArgsConstructor
@com.fasterxml.jackson.annotation.JsonIgnoreProperties(value = {"addresses"})
public class EstimateRequest {
	// 화면(메인 계산기·등록 폼)이 받는 범위와 같게: 0.1 ~ 2,000km. 범위 밖 값이 계산식에 들어가 int 가 넘치지 않게 막음
	@NotNull(message = "거리(km)를 입력해 주세요.")
	@DecimalMin(value = "0.1", message = "거리는 0.1km 이상이어야 해요.")
	@DecimalMax(value = "2000", message = "거리는 2,000km 이하로 입력해 주세요.")
	private BigDecimal distanceKm;
	@NotNull(message = "톤수를 선택해 주세요.")
	private BigDecimal requiredTonnage;
	private VehicleType requiredVehicleType;
	private CargoTemperature cargoTemperature;
	private boolean fragile;
	// P4 2단계: 안 보내면 false · 0 · null(편도) → 지금과 같은 금액
	private boolean urgent;
	@Min(value = 0, message = "경유지 수가 올바르지 않아요.")
	@Max(value = 50, message = "경유지 수가 올바르지 않아요.")
	private int stopCount;
	private TripType tripType;

	/** 화면 선택지(1 · 1.4 · 2.5 · 3.5 · 5 · 8 · 11 · 14 · 18 · 25톤)만 받음. 비어 있으면 위 @NotNull 이 먼저 막음 */
	@jakarta.validation.constraints.AssertTrue(message = "선택할 수 없는 톤수예요.")
	private boolean isTonnageAllowed() {
		return requiredTonnage == null || ALLOWED_TONNAGE.stream().anyMatch(t -> t.compareTo(requiredTonnage) == 0);
	}

	private static final java.util.List<BigDecimal> ALLOWED_TONNAGE = java.util.List.of("1", "1.4", "2.5", "3.5", "5", "8",
			"11", "14", "18", "25").stream().map(BigDecimal::new).toList();
}
