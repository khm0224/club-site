package com.bootcamp.backend.recurring.dto;

import java.time.LocalDate;
import java.time.LocalTime;

import com.bootcamp.backend.recurring.entity.RecurringExceptionType;

import jakarta.validation.constraints.NotNull;

/**
 * 정기 배송 날짜 예외 등록 (P5-3). exceptionType:
 * SKIP(쉬기, 시각 · 대수 없음) / EXTRA(반복 요일이 아닌 날 추가 운행, 시각 · 대수는 선택) /
 * OVERRIDE(반복 요일의 그 날만 시각 · 대수 변경, 둘 중 하나 이상). 안 보낸 시각 · 대수는 규칙 값을 씀
 */
public record RecurringExceptionRequest(
		@NotNull(message = "날짜를 입력해 주세요.") LocalDate serviceDate,
		@NotNull(message = "예외 종류를 골라 주세요. (SKIP · EXTRA · OVERRIDE)") RecurringExceptionType exceptionType,
		LocalTime pickupTime,
		Integer vehicleCount,
		String reason) {
}
