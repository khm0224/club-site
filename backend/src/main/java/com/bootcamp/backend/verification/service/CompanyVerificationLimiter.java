package com.bootcamp.backend.verification.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import com.bootcamp.backend.common.exception.BusinessException;

/**
 * 회사(사업자) 인증 실패 횟수 제한 (REPORT 7). 회원 번호 기준 1시간 안에 5번 실패하면 1시간 잠금 (429), 통과하면 초기화.
 * 개업일 · 대표자명을 하나씩 바꿔 가며 맞춰 보지 못하게. 실패 화면 · 문구(어느 항목이 틀렸는지)는 시연용이라 그대로 둠.
 * 저장은 서버 메모리 (휴대폰 인증번호 제한 PhoneCodeLimiter 와 같은 방식, 서버를 다시 켜면 초기화).
 */
@Component
public class CompanyVerificationLimiter {

	static final int MAX_FAILURES = 5;
	static final Duration WINDOW = Duration.ofHours(1);
	static final Duration LOCK = Duration.ofHours(1);
	private static final int PURGE_THRESHOLD = 10_000;
	public static final String LOCKED = "사업자 인증을 여러 번 실패했습니다. 1시간 후 다시 시도해 주세요.";

	private final Clock clock;
	private final Map<Long, Failures> failures = new ConcurrentHashMap<>();

	/** count = 지금 창(windowStart 부터 1시간) 안의 실패 수, lockedUntil = 잠금 끝나는 시각 (없으면 null) */
	private record Failures(int count, Instant windowStart, Instant lockedUntil) {

		boolean stale(Instant now) {
			return lockedUntil != null ? !now.isBefore(lockedUntil) : !now.isBefore(windowStart.plus(WINDOW));
		}
	}

	public CompanyVerificationLimiter() {
		this(Clock.systemUTC());
	}

	/** 테스트에서 시간을 움직이려고 */
	CompanyVerificationLimiter(Clock clock) {
		this.clock = clock;
	}

	/** 잠겨 있으면 429 */
	public void checkNotLocked(Long userId) {
		Failures f = failures.get(userId);
		if (f != null && f.lockedUntil() != null && clock.instant().isBefore(f.lockedUntil())) {
			throw new BusinessException(HttpStatus.TOO_MANY_REQUESTS, LOCKED);
		}
	}

	/** 실패 1번 기록. 이번에 잠겼으면 true */
	public boolean recordFailure(Long userId) {
		Instant now = clock.instant();
		Failures f = failures.compute(userId, (k, old) -> {
			Failures cur = (old == null || old.stale(now)) ? new Failures(0, now, null) : old;
			int count = cur.count() + 1;
			return new Failures(count, cur.windowStart(), count >= MAX_FAILURES ? now.plus(LOCK) : null);
		});
		if (failures.size() > PURGE_THRESHOLD) {
			failures.values().removeIf(x -> x.stale(now));
		}
		return f.lockedUntil() != null;
	}

	public void reset(Long userId) {
		failures.remove(userId);
	}
}
