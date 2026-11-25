package com.bootcamp.backend.verification.service;

import static org.junit.jupiter.api.Assertions.*;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.common.exception.BusinessException;

/** REPORT 7 시간 규칙 (1시간 창 · 1시간 잠금 · 통과하면 초기화). 서버 테스트로는 시간을 못 움직여서 따로 확인 */
class CompanyVerificationLimiterTest {

	static class TestClock extends Clock {
		Instant now = Instant.parse("2026-11-25T00:00:00Z");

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

	final TestClock clock = new TestClock();
	final CompanyVerificationLimiter limiter = new CompanyVerificationLimiter(clock);

	@Test
	void 다섯_번째_실패에서_잠기고_한_시간_뒤_풀린다() {
		for (int i = 0; i < 4; i++) {
			assertFalse(limiter.recordFailure(1L));
		}
		limiter.checkNotLocked(1L);
		assertTrue(limiter.recordFailure(1L));
		assertThrows(BusinessException.class, () -> limiter.checkNotLocked(1L));
		limiter.checkNotLocked(2L); // 다른 회원은 그대로

		clock.plus(Duration.ofMinutes(59));
		assertThrows(BusinessException.class, () -> limiter.checkNotLocked(1L));
		clock.plus(Duration.ofMinutes(1));
		limiter.checkNotLocked(1L);
		assertFalse(limiter.recordFailure(1L), "잠금이 끝나면 처음부터 셈");
	}

	@Test
	void 창이_지나면_처음부터_세고_통과하면_초기화() {
		for (int i = 0; i < 4; i++) {
			limiter.recordFailure(1L);
		}
		clock.plus(Duration.ofHours(1));
		assertFalse(limiter.recordFailure(1L), "1시간 창이 지나 새로 셈");

		for (int i = 0; i < 3; i++) {
			limiter.recordFailure(1L);
		}
		limiter.reset(1L);
		for (int i = 0; i < 4; i++) {
			assertFalse(limiter.recordFailure(1L));
		}
	}
}
