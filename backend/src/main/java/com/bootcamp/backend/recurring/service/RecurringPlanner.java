package com.bootcamp.backend.recurring.service;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Optional;

import com.bootcamp.backend.recurring.entity.RecurringShipment;
import com.bootcamp.backend.recurring.entity.RecurringShipmentException;

/**
 * 이 날짜에 회차를 만들지, 만든다면 몇 시 · 몇 대인지 정하는 규칙 (P5-2 · P5-3). 저장소를 읽지 않는 순수 계산이라 단위 테스트로 확인.
 * <ul>
 * <li>운행 중(ACTIVE)이 아니면 만들지 않음</li>
 * <li>예외 없음: 기간 안이고 반복 요일이면 규칙의 시각 · 대수</li>
 * <li>SKIP(쉬기): 만들지 않음</li>
 * <li>EXTRA(추가 운행): 반복 요일 · 기간과 상관없이 만듦 (예외의 시각 · 대수가 있으면 그 값, 없으면 규칙 값)</li>
 * <li>OVERRIDE(시각 · 대수 변경): 기간 안이고 반복 요일일 때만, 예외의 값(없는 칸은 규칙 값)</li>
 * </ul>
 */
public final class RecurringPlanner {

	private RecurringPlanner() {
	}

	/** 확정된 시각 · 대수와 적용한 예외 (예외가 없으면 null) */
	public record Plan(LocalTime pickupTime, int vehicleCount, RecurringShipmentException exception) {
	}

	public static Optional<Plan> plan(RecurringShipment rule, LocalDate date, RecurringShipmentException exception) {
		if (!rule.isActive()) {
			return Optional.empty();
		}
		boolean regularDay = !date.isBefore(rule.getStartDate()) && !date.isAfter(rule.getEndDate())
				&& RecurringDays.matches(rule.getRepeatDays(), date);

		if (exception == null) {
			return regularDay ? Optional.of(new Plan(rule.getPickupTime(), rule.getVehicleCount(), null)) : Optional.empty();
		}
		return switch (exception.getExceptionType()) {
		case SKIP -> Optional.empty();
		case EXTRA -> Optional.of(withException(rule, exception));
		case OVERRIDE -> regularDay ? Optional.of(withException(rule, exception)) : Optional.empty();
		};
	}

	private static Plan withException(RecurringShipment rule, RecurringShipmentException e) {
		return new Plan(e.getPickupTime() != null ? e.getPickupTime() : rule.getPickupTime(),
				e.getVehicleCount() != null ? e.getVehicleCount() : rule.getVehicleCount(), e);
	}
}
