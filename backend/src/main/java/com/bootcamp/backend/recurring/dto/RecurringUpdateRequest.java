package com.bootcamp.backend.recurring.dto;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import jakarta.validation.constraints.NotNull;

/**
 * 정기 배송 규칙 수정 (P5-1): 앞으로 만들 회차의 조건을 **통째로** 바꿈 (이미 만든 회차 · 요청은 그대로).
 * 원본 요청은 못 바꿈 (다른 요청으로 하려면 새 규칙). preferredDriverId 를 안 보내면 우선 기사 없음
 */
public record RecurringUpdateRequest(
		List<String> repeatDays,
		@NotNull(message = "상차 시각을 입력해 주세요.") LocalTime pickupTime,
		@NotNull(message = "시작일을 입력해 주세요.") LocalDate startDate,
		@NotNull(message = "종료일을 입력해 주세요.") LocalDate endDate,
		Integer vehicleCount,
		Long preferredDriverId) {
}
