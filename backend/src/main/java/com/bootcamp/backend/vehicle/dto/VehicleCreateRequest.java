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
}
