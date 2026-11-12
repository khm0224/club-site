package com.bootcamp.backend.vehicle.dto;

import java.math.BigDecimal;

import com.bootcamp.backend.vehicle.entity.VehicleType;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@NoArgsConstructor
public class VehicleCreateRequest {

	@NotBlank(message = "차량 번호를 입력해 주세요.")
	private String plateNumber;

	@NotNull(message = "차종을 선택해 주세요.")
	private VehicleType vehicleType;

	@NotNull(message = "적재 톤수를 입력해 주세요.")
	@DecimalMin(value = "0.5", message = "톤수는 0.5 이상이어야 합니다.")
	@DecimalMax(value = "25.0", message = "톤수는 25 이하여야 합니다.")
	private BigDecimal tonnage;

	/** 리프트(파워게이트) 장착 여부. 안 보내면 없음 */
	private Boolean hasLift;

	/** 적재함 길이 · 폭 · 높이 (cm, 선택) */
	@DecimalMin(value = "1", message = "적재함 길이는 1cm 이상이어야 합니다.")
	@DecimalMax(value = "2000", message = "적재함 길이는 2000cm 이하여야 합니다.")
	private BigDecimal cargoLengthCm;

	@DecimalMin(value = "1", message = "적재함 폭은 1cm 이상이어야 합니다.")
	@DecimalMax(value = "300", message = "적재함 폭은 300cm 이하여야 합니다.")
	private BigDecimal cargoWidthCm;

	@DecimalMin(value = "1", message = "적재함 높이는 1cm 이상이어야 합니다.")
	@DecimalMax(value = "400", message = "적재함 높이는 400cm 이하여야 합니다.")
	private BigDecimal cargoHeightCm;
}
