package com.bootcamp.backend.recurring.dto;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import jakarta.validation.constraints.NotNull;

/**
 * 정기 배송 규칙 만들기 (P5-1). 원본 요청(templateShipmentId)을 "틀"로, 정해진 요일마다 복사해 자동 등록.
 * repeatDays = ["TUE","FRI"] (MON~SUN, 순서 · 중복은 서버가 정리). vehicleCount 를 안 보내면 1.
 * preferredDriverId = 우선 배정할 기사 (없으면 바로 공개). excludedCargoConfirmed 는 true 여야 함 (1-5, 규칙 만들 때 다시 확인)
 */
public record RecurringCreateRequest(
		@NotNull(message = "원본 요청을 골라 주세요.") Long templateShipmentId,
		List<String> repeatDays,
		@NotNull(message = "상차 시각을 입력해 주세요.") LocalTime pickupTime,
		@NotNull(message = "시작일을 입력해 주세요.") LocalDate startDate,
		@NotNull(message = "종료일을 입력해 주세요.") LocalDate endDate,
		Integer vehicleCount,
		Long preferredDriverId,
		Boolean excludedCargoConfirmed) {
}
