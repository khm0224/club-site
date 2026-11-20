package com.bootcamp.backend.settlement.dto;

import java.math.BigDecimal;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

/** 관리자: 확정 전 운임 고치기 { fareAmount } */
public record FareChangeRequest(
		@NotNull(message = "운임을 입력해 주세요.") @DecimalMin(value = "0", message = "운임은 0원 이상이어야 합니다.")
		@Digits(integer = 10, fraction = 0, message = "운임은 원 단위 정수로 입력해 주세요.") BigDecimal fareAmount) {
}
