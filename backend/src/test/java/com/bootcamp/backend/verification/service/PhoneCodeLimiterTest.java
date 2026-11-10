package com.bootcamp.backend.verification.service;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import com.bootcamp.backend.common.exception.BusinessException;

/** S2 시간 규칙 (60초 대기 · 1시간 5번 · 틀린 5번 1시간 잠금). 서버 테스트로는 시간을 못 움직여서 따로 확인 */
class PhoneCodeLimiterTest {

	/** 손으로 움직이는 시계 */
	static class TestClock extends Clock {
		Instant now = Instant.parse("2026-11-10T00:00:00Z");

		void plus(Duration d) {
			now = now.plus(d);
		}

		@Override
		public Instant instant() {
			return now;
		}

		@Override
		public ZoneId getZone() {
			return ZoneOffset.UTC;
		}

		@Override
		public Clock withZone(ZoneId zone) {
			return this;
		}
	}

	private final TestClock clock = new TestClock();
	private final PhoneCodeLimiter limiter = new PhoneCodeLimiter(clock);

	@Test
	void 재요청은_60초_뒤부터() {
		limiter.acquireRequest("u1");
		clock.plus(Duration.ofSeconds(59));
		assertRejected(PhoneCodeLimiter.RESEND_TOO_SOON, () -> limiter.acquireRequest("u1"));
		clock.plus(Duration.ofSeconds(1));
		assertDoesNotThrow(() -> limiter.acquireRequest("u1"));
	}

	@Test
	void 한시간에_다섯번까지_창이_지나면_다시_가능() {
		for (int i = 1; i <= 5; i++) {
			limiter.acquireRequest("u2");
			clock.plus(Duration.ofMinutes(1));
		}
		assertRejected(PhoneCodeLimiter.TOO_MANY_REQUESTS, () -> limiter.acquireRequest("u2"));

		clock.plus(Duration.ofMinutes(55)); // 첫 요청부터 1시간
		assertDoesNotThrow(() -> limiter.acquireRequest("u2"));
	}

	@Test
	void 횟수를_다_썼으면_60초_안이어도_횟수_문구가_먼저() {
		for (int i = 1; i <= 5; i++) {
			limiter.acquireRequest("u3");
			if (i < 5) {
				clock.plus(Duration.ofMinutes(1));
			}
		}
		assertRejected(PhoneCodeLimiter.TOO_MANY_REQUESTS, () -> limiter.acquireRequest("u3"));
	}

	@Test
	void 틀린_다섯번에_잠기고_요청도_막히다가_한시간_뒤_풀린다() {
		for (int i = 1; i <= 4; i++) {
			assertFalse(limiter.recordWrong("u4"), i + "번째는 아직 잠금 아님");
		}
		assertTrue(limiter.recordWrong("u4"));
		assertRejected(PhoneCodeLimiter.LOCKED, () -> limiter.checkNotLocked("u4"));
		assertRejected(PhoneCodeLimiter.LOCKED, () -> limiter.acquireRequest("u4"));

		clock.plus(Duration.ofMinutes(59));
		assertRejected(PhoneCodeLimiter.LOCKED, () -> limiter.checkNotLocked("u4"));
		clock.plus(Duration.ofMinutes(1));
		assertDoesNotThrow(() -> limiter.checkNotLocked("u4"));
		assertFalse(limiter.recordWrong("u4"), "풀린 뒤에는 처음부터 다시 셈");
	}

	@Test
	void 틀린_횟수는_한시간_창이_지나면_초기화_맞히면_초기화() {
		for (int i = 0; i < 4; i++) {
			limiter.recordWrong("u5");
		}
		clock.plus(Duration.ofHours(1));
		assertFalse(limiter.recordWrong("u5"), "창이 지났으니 1번째");

		for (int i = 0; i < 3; i++) {
			limiter.recordWrong("u5");
		}
		limiter.clearWrong("u5");
		for (int i = 1; i <= 4; i++) {
			assertFalse(limiter.recordWrong("u5"), "맞혀서 초기화됐으니 " + i + "번째");
		}
	}

	private static void assertRejected(String message, Executable call) {
		BusinessException e = assertThrows(BusinessException.class, call);
		assertEquals(429, e.getStatus().value());
		assertEquals(message, e.getMessage());
	}
}
