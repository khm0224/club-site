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
 * S2 휴대폰 인증번호 요청 · 확인 제한 (서버 메모리). 본인인증(S2)과 비밀번호 재설정(S3)이 같은 규칙을 씀.
 * - 재요청은 직전 요청 60초 후부터, 1시간에 5번까지 (창은 그 시간의 첫 요청부터)
 * - 틀린 횟수는 재요청해도 이어서 셈: 1시간 안에 5번 틀리면 1시간 잠금 (요청 · 확인 모두 막힘), 맞히면 초기화
 * 키는 부르는 쪽이 정함 (본인인증 = "verify:{userId}", 재설정 = "reset:{이메일}|{번호}") → 서로 횟수가 섞이지 않음.
 */
@Component
public class PhoneCodeLimiter {

	static final Duration RESEND_WAIT = Duration.ofSeconds(60);
	static final int MAX_REQUESTS = 5;
	static final int MAX_WRONG = 5;
	static final Duration WINDOW = Duration.ofHours(1);
	static final Duration LOCK = Duration.ofHours(1);
	/** 재설정은 아무 이메일이나 넣을 수 있음 → 이 개수를 넘으면 지난 기록을 정리 */
	private static final int PURGE_THRESHOLD = 10_000;

	static final String RESEND_TOO_SOON = "60초 후에 다시 요청할 수 있습니다.";
	static final String TOO_MANY_REQUESTS = "인증번호 요청이 너무 많습니다. 1시간 후 다시 시도해 주세요.";
	static final String LOCKED = "인증번호를 5번 틀렸습니다. 1시간 후 다시 시도해 주세요.";

	private final Clock clock;
	private final Map<String, Requests> requests = new ConcurrentHashMap<>();
	private final Map<String, Wrongs> wrongs = new ConcurrentHashMap<>();

	/** count = 지금 창(windowStart 부터 1시간) 안의 요청 수, lastAt = 마지막 요청 시각 */
	private record Requests(int count, Instant windowStart, Instant lastAt) {

		boolean stale(Instant now) {
			return !now.isBefore(windowStart.plus(WINDOW)) && !now.isBefore(lastAt.plus(RESEND_WAIT));
		}
	}

	/** count = 지금 창 안의 틀린 수, lockedUntil = 잠금 끝나는 시각 (없으면 null) */
	private record Wrongs(int count, Instant windowStart, Instant lockedUntil) {

		boolean stale(Instant now) {
			return lockedUntil != null ? !now.isBefore(lockedUntil) : !now.isBefore(windowStart.plus(WINDOW));
		}
	}

	public PhoneCodeLimiter() {
		this(Clock.systemUTC());
	}

	/** 테스트에서 시간을 움직이려고 */
	PhoneCodeLimiter(Clock clock) {
		this.clock = clock;
	}

	/** 인증번호 1번 발급을 기록. 잠금 · 1시간 5번 초과 · 60초 안 재요청이면 429 (기록하지 않음) */
	public void acquireRequest(String key) {
		checkNotLocked(key);
		Instant now = clock.instant();
		requests.compute(key, (k, old) -> {
			boolean newWindow = old == null || !now.isBefore(old.windowStart().plus(WINDOW));
			// 5번을 다 쓴 경우를 먼저: 60초 문구를 보고 기다렸는데 다시 막히는 일 없게
			if (!newWindow && old.count() >= MAX_REQUESTS) {
				throw tooMany(TOO_MANY_REQUESTS);
			}
			// 창이 막 바뀌었어도 직전 요청과 60초는 떨어져야 함
			if (old != null && now.isBefore(old.lastAt().plus(RESEND_WAIT))) {
				throw tooMany(RESEND_TOO_SOON);
			}
			return newWindow ? new Requests(1, now, now) : new Requests(old.count() + 1, old.windowStart(), now);
		});
		if (requests.size() > PURGE_THRESHOLD) {
			requests.values().removeIf(r -> r.stale(now));
		}
	}

	/** 틀린 횟수로 잠긴 상태면 429 */
	public void checkNotLocked(String key) {
		Wrongs w = wrongs.get(key);
		if (w != null && w.lockedUntil() != null && clock.instant().isBefore(w.lockedUntil())) {
			throw locked();
		}
	}

	/** 틀린 번호 1번 기록. 이번에 잠겼으면 true */
	public boolean recordWrong(String key) {
		Instant now = clock.instant();
		Wrongs w = wrongs.compute(key, (k, old) -> {
			Wrongs cur = (old == null || old.stale(now)) ? new Wrongs(0, now, null) : old;
			int count = cur.count() + 1;
			return new Wrongs(count, cur.windowStart(), count >= MAX_WRONG ? now.plus(LOCK) : null);
		});
		if (wrongs.size() > PURGE_THRESHOLD) {
			wrongs.values().removeIf(x -> x.stale(now));
		}
		return w.lockedUntil() != null;
	}

	/** 맞히면 틀린 횟수 초기화 (요청 횟수는 그대로) */
	public void clearWrong(String key) {
		wrongs.remove(key);
	}

	public static BusinessException locked() {
		return tooMany(LOCKED);
	}

	private static BusinessException tooMany(String message) {
		return new BusinessException(HttpStatus.TOO_MANY_REQUESTS, message);
	}
}
