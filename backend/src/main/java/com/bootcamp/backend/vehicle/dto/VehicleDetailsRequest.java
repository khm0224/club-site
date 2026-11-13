package com.bootcamp.backend.vehicle.dto;

import java.math.BigDecimal;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * 차량 수정 (P3-7): 리프트 · 적재함 크기. 차종 · 톤수 · 번호는 기관 확인을 거친 값이라 여기서 못 바꿈.
 * 보낸 값으로 통째로 바꿈 (비워 보내면 삭제, hasLift 를 안 보내면 없음)
 */
@Getter
@NoArgsConstructor
public class VehicleDetailsRequest {

	private Boolean hasLift;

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
