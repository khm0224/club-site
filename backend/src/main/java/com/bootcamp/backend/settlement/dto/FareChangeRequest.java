package com.bootcamp.backend.settlement.dto;

import java.math.BigDecimal;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

/** 관리자: 확정 전 운임 고치기 { fareAmount } */
public record FareChangeRequest(
		@NotNull(message = "운임을 입력해 주세요.") @DecimalMin(value = "0", message = "운임은 0원 이상이어야 합니다.") BigDecimal fareAmount) {
}
