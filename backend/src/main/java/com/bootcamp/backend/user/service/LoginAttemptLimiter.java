package com.bootcamp.backend.user.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Component;

/**
 * S1 로그인 실패 횟수 제한. 15분 안에 5번 실패 → 15분 잠금. 성공하면 초기화.
 * 키: 찾은 계정이 있으면 계정 번호(accountKey, REPORT 21 — 이메일 변형마다 따로 세지 않게),
 * 가입 안 된 이메일은 그 이메일(소문자)로 똑같이 셈 (계정 존재 여부 노출 방지).
 * 저장은 서버 메모리 (휴대폰 인증번호와 같은 방식, 서버를 다시 켜면 초기화).
 */
@Component
public class LoginAttemptLimiter {

	/** 계정 번호 키. 이메일 키와 겹치지 않음 (이메일에는 @ 가 있음) */
	public static String accountKey(Long userId) {
		return "user:" + userId;
	}

	static final int MAX_FAILURES = 5;
	static final Duration WINDOW = Duration.ofMinutes(15);
	static final Duration LOCK = Duration.ofMinutes(15);
	/** 아무 이메일이나 계속 넣어도 메모리가 끝없이 늘지 않게, 이 개수를 넘으면 지난 기록을 정리 */
	private static final int PURGE_THRESHOLD = 10_000;

	private final Clock clock;
	private final Map<String, Attempt> attempts = new ConcurrentHashMap<>();

	/** failures = 지금 창(windowStart 부터 15분) 안의 실패 수, lockedUntil = 잠금 끝나는 시각 (없으면 null) */
	private record Attempt(int failures, Instant windowStart, Instant lockedUntil) {

		boolean stale(Instant now) {
			return lockedUntil != null ? !now.isBefore(lockedUntil) : !now.isBefore(windowStart.plus(WINDOW));
		}
	}

	public LoginAttemptLimiter() {
		this(Clock.systemUTC());
	}

	/** 테스트에서 시간을 움직이려고 */
	LoginAttemptLimiter(Clock clock) {
		this.clock = clock;
	}

	public boolean isLocked(String email) {
		Attempt a = attempts.get(key(email));
		return a != null && a.lockedUntil() != null && clock.instant().isBefore(a.lockedUntil());
	}

	/** 실패 1번 기록. 이번 실패로 잠겼으면 true */
	public boolean recordFailure(String email) {
		Instant now = clock.instant();
		Attempt a = attempts.compute(key(email), (k, old) -> {
			Attempt cur = (old == null || old.stale(now)) ? new Attempt(0, now, null) : old;
			int failures = cur.failures() + 1;
			return new Attempt(failures, cur.windowStart(), failures >= MAX_FAILURES ? now.plus(LOCK) : null);
		});
		if (attempts.size() > PURGE_THRESHOLD) {
			attempts.values().removeIf(x -> x.stale(now));
		}
		return a.lockedUntil() != null;
	}

	public void reset(String email) {
		attempts.remove(key(email));
	}

	private static String key(String email) {
		return email.trim().toLowerCase(java.util.Locale.ROOT);
	}
}
