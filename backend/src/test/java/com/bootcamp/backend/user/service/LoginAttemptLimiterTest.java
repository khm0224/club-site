package com.bootcamp.backend.user.service;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import org.junit.jupiter.api.Test;

/** S1 시간 규칙 (15분 창 · 15분 잠금). 서버 테스트로는 시간을 못 움직여서 따로 확인 */
class LoginAttemptLimiterTest {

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
	private final LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);

	@Test
	void 다섯번째_실패에서_잠기고_15분_뒤_풀린다() {
		for (int i = 1; i <= 4; i++) {
			assertFalse(limiter.recordFailure("a@test.com"), i + "번째 실패는 아직 잠금 아님");
		}
		assertTrue(limiter.recordFailure("A@Test.com "), "5번째에 잠금 (대소문자 · 공백 무시)");
		assertTrue(limiter.isLocked("a@test.com"));

		clock.plus(Duration.ofMinutes(14));
		assertTrue(limiter.isLocked("a@test.com"));
		clock.plus(Duration.ofMinutes(1));
		assertFalse(limiter.isLocked("a@test.com"), "15분 지나면 풀림");
		assertFalse(limiter.recordFailure("a@test.com"), "풀린 뒤에는 처음부터 다시 셈");
	}

	@Test
	void 창_15분이_지나면_실패_횟수가_초기화된다() {
		for (int i = 0; i < 4; i++) {
			limiter.recordFailure("b@test.com");
		}
		clock.plus(Duration.ofMinutes(15));
		assertFalse(limiter.recordFailure("b@test.com"), "창이 지났으니 1번째 실패");
	}

	@Test
	void 성공하면_초기화된다() {
		for (int i = 0; i < 4; i++) {
			limiter.recordFailure("c@test.com");
		}
		limiter.reset("c@test.com");
		assertFalse(limiter.recordFailure("c@test.com"));
	}
}
