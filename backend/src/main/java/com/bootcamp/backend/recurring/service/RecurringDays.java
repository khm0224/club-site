package com.bootcamp.backend.recurring.service;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.Collection;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import com.bootcamp.backend.common.exception.BusinessException;

/**
 * 정기 배송 반복 요일 (recurring_shipments.repeat_days). 저장 모양 = "MON,TUE,..." 정규 순서(월~일) · 중복 없음 (chk_recurring_days).
 * 스케줄러(P5-2)가 "이 날짜가 반복 요일인가"를 물을 때도 같은 도구를 씀.
 */
public final class RecurringDays {

	private RecurringDays() {
	}

	/** 요일 이름("MON"·"mon" 등)들을 정규 순서 · 중복 없이 한 줄로. 비었거나 모르는 값이면 400 */
	public static String normalize(Collection<String> days) {
		if (days == null || days.isEmpty()) {
			throw BusinessException.badRequest("반복 요일을 한 개 이상 골라 주세요.");
		}
		Set<DayOfWeek> set = EnumSet.noneOf(DayOfWeek.class);
		for (String d : days) {
			set.add(parseDay(d));
		}
		return set.stream().map(RecurringDays::code).collect(Collectors.joining(","));
	}

	/** 저장된 "MON,TUE" → 요일 집합 */
	public static Set<DayOfWeek> parse(String repeatDays) {
		Set<DayOfWeek> set = EnumSet.noneOf(DayOfWeek.class);
		for (String d : repeatDays.split(",")) {
			set.add(parseDay(d));
		}
		return set;
	}

	/** 저장된 "MON,TUE" → ["MON","TUE"] (응답용) */
	public static List<String> toList(String repeatDays) {
		return List.of(repeatDays.split(","));
	}

	public static boolean matches(String repeatDays, LocalDate date) {
		return parse(repeatDays).contains(date.getDayOfWeek());
	}

	/** 화면 · 알림용 "화 · 금" */
	public static String label(String repeatDays) {
		return parse(repeatDays).stream().map(RecurringDays::korean).collect(Collectors.joining(" · "));
	}

	private static DayOfWeek parseDay(String raw) {
		String s = raw == null ? "" : raw.trim().toUpperCase();
		for (DayOfWeek d : DayOfWeek.values()) {
			if (code(d).equals(s)) {
				return d;
			}
		}
		throw BusinessException.badRequest("요일 값이 올바르지 않습니다. (MON · TUE · WED · THU · FRI · SAT · SUN)");
	}

	private static String code(DayOfWeek d) {
		return d.name().substring(0, 3);
	}

	private static String korean(DayOfWeek d) {
		return switch (d) {
		case MONDAY -> "월";
		case TUESDAY -> "화";
		case WEDNESDAY -> "수";
		case THURSDAY -> "목";
		case FRIDAY -> "금";
		case SATURDAY -> "토";
		case SUNDAY -> "일";
		};
	}
}
