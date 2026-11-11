package com.bootcamp.backend.recurring.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

import com.bootcamp.backend.recurring.entity.RecurringExceptionType;
import com.bootcamp.backend.recurring.entity.RecurringShipmentException;

/** 날짜 예외 한 건 (P5-3). applied = 그 날짜의 요청이 이미 만들어진 뒤(쉬는 날이면 그 요청이 취소된 상태)라 지울 수 없음 */
public record RecurringExceptionResponse(Long exceptionId, Long recurringId, LocalDate serviceDate,
		RecurringExceptionType exceptionType, String exceptionTypeLabel, LocalTime pickupTime, Integer vehicleCount,
		String reason, boolean applied, LocalDateTime createdAt) {

	public static RecurringExceptionResponse from(RecurringShipmentException e, boolean applied) {
		return new RecurringExceptionResponse(e.getExceptionId(), e.getRecurring().getRecurringId(), e.getServiceDate(),
				e.getExceptionType(), e.getExceptionType().getLabel(), e.getPickupTime(), e.getVehicleCount(),
				e.getReason(), applied, e.getCreatedAt());
	}
}
