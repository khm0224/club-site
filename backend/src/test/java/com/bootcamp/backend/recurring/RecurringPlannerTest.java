package com.bootcamp.backend.recurring;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.recurring.entity.RecurringExceptionType;
import com.bootcamp.backend.recurring.entity.RecurringShipment;
import com.bootcamp.backend.recurring.entity.RecurringShipmentException;
import com.bootcamp.backend.recurring.service.RecurringPlanner;
import com.bootcamp.backend.recurring.service.RecurringPlanner.Plan;

/** 이 날짜에 회차를 만들지 · 몇 시 몇 대인지 (P5-2 · P5-3 규칙). 저장소 없이 계산만 확인 */
class RecurringPlannerTest {

	// 2026-11-10 은 화요일. 규칙: 화 · 금 09:00 1대, 2026-11-10 ~ 2026-12-31
	private static final LocalDate TUE = LocalDate.of(2026, 11, 17);
	private static final LocalDate WED = LocalDate.of(2026, 11, 18);
	private static final LocalDate FRI = LocalDate.of(2026, 11, 20);

	private final RecurringShipment rule = rule();

	private static RecurringShipment rule() {
		return RecurringShipment.create(null, "TUE,FRI", LocalTime.of(9, 0), LocalDate.of(2026, 11, 10),
				LocalDate.of(2026, 12, 31), 1, null, null, "2026-11-06");
	}

	private static RecurringShipmentException ex(RecurringExceptionType type, LocalTime time, Integer count) {
		return RecurringShipmentException.create(null, null, type, time, count, null, null);
	}

	@Test
	void 반복_요일이고_기간_안이면_규칙_값으로_만든다() {
		for (LocalDate d : new LocalDate[] { TUE, FRI }) {
			Plan p = RecurringPlanner.plan(rule, d, null).orElseThrow();
			assertEquals(LocalTime.of(9, 0), p.pickupTime());
			assertEquals(1, p.vehicleCount());
			assertNull(p.exception());
		}
	}

	@Test
	void 요일이_아니거나_기간_밖이면_만들지_않는다() {
		assertTrue(RecurringPlanner.plan(rule, WED, null).isEmpty(), "수요일");
		assertTrue(RecurringPlanner.plan(rule, LocalDate.of(2026, 11, 3), null).isEmpty(), "시작일 전 화요일");
		assertTrue(RecurringPlanner.plan(rule, LocalDate.of(2027, 1, 5), null).isEmpty(), "종료일 뒤 화요일");
		assertTrue(RecurringPlanner.plan(rule, LocalDate.of(2026, 11, 10), null).isPresent(), "시작일 당일은 포함");
		assertTrue(RecurringPlanner.plan(rule, LocalDate.of(2026, 12, 29), null).isPresent(), "종료일 앞날까지");
	}

	@Test
	void 일시_중지와_종료된_규칙은_만들지_않는다() {
		RecurringShipment paused = rule();
		paused.pause();
		assertTrue(RecurringPlanner.plan(paused, TUE, null).isEmpty());
		RecurringShipment ended = rule();
		ended.end();
		assertTrue(RecurringPlanner.plan(ended, TUE, null).isEmpty());
		paused.resume();
		assertTrue(RecurringPlanner.plan(paused, TUE, null).isPresent(), "다시 시작하면 만듦");
	}

	@Test
	void SKIP_은_반복_요일에도_만들지_않는다() {
		assertTrue(RecurringPlanner.plan(rule, TUE, ex(RecurringExceptionType.SKIP, null, null)).isEmpty());
	}

	@Test
	void EXTRA_는_요일_기간과_상관없이_만들고_값이_없으면_규칙_값() {
		Plan same = RecurringPlanner.plan(rule, WED, ex(RecurringExceptionType.EXTRA, null, null)).orElseThrow();
		assertEquals(LocalTime.of(9, 0), same.pickupTime());
		assertEquals(1, same.vehicleCount());

		RecurringShipmentException custom = ex(RecurringExceptionType.EXTRA, LocalTime.of(14, 0), 2);
		Plan p = RecurringPlanner.plan(rule, WED, custom).orElseThrow();
		assertEquals(LocalTime.of(14, 0), p.pickupTime());
		assertEquals(2, p.vehicleCount());
		assertEquals(custom, p.exception());

		assertTrue(RecurringPlanner.plan(rule, LocalDate.of(2027, 2, 3), ex(RecurringExceptionType.EXTRA, null, null))
				.isPresent(), "기간 밖 추가 운행");
	}

	@Test
	void OVERRIDE_는_반복_요일에만_바꾼_값을_쓰고_없는_칸은_규칙_값() {
		Plan timeOnly = RecurringPlanner.plan(rule, TUE, ex(RecurringExceptionType.OVERRIDE, LocalTime.of(7, 30), null))
				.orElseThrow();
		assertEquals(LocalTime.of(7, 30), timeOnly.pickupTime());
		assertEquals(1, timeOnly.vehicleCount());

		Plan countOnly = RecurringPlanner.plan(rule, FRI, ex(RecurringExceptionType.OVERRIDE, null, 3)).orElseThrow();
		assertEquals(LocalTime.of(9, 0), countOnly.pickupTime());
		assertEquals(3, countOnly.vehicleCount());

		Optional<Plan> offDay = RecurringPlanner.plan(rule, WED, ex(RecurringExceptionType.OVERRIDE, LocalTime.of(7, 30), 2));
		assertTrue(offDay.isEmpty(), "반복 요일이 아닌 날의 OVERRIDE 는 만들지 않음 (그날 운행하려면 EXTRA)");
	}
}
