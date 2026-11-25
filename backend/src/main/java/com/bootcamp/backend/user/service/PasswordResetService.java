package com.bootcamp.backend.user.service;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.repository.UserRepository;
import com.bootcamp.backend.verification.service.PhoneCodeLimiter;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * S3 비밀번호 재설정 (로그인 안 함).
 * - 이메일 · 휴대폰이 일치하는 본인인증 완료 회원에게만 인증번호 발송. 응답은 일치 여부와 관계없이 같음 (계정 존재 노출 방지)
 * - 인증번호는 응답에 넣지 않고 서버 로그에만 (문자 발송 흉내). 응답에 넣으면 남의 이메일 · 번호만 알아도 비밀번호를 바꿈
 * - 일치하지 않아도 가짜 기록을 남겨서, 확인 단계에서도 "올바르지 않습니다" 로 똑같이 보이게 함
 * - 유효 3분, 요청 · 틀린 횟수 제한은 본인인증(S2)과 같은 규칙 (PhoneCodeLimiter, 키 = 이메일 + 번호)
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class PasswordResetService {

	private static final Duration TTL = Duration.ofMinutes(3);
	private static final int PURGE_THRESHOLD = 10_000;

	private final UserRepository userRepository;
	private final PasswordEncoder passwordEncoder;
	private final PhoneCodeLimiter phoneCodeLimiter;
	private final LoginAttemptLimiter loginAttemptLimiter;

	private final SecureRandom random = new SecureRandom();
	private final Map<String, Pending> pendingByKey = new ConcurrentHashMap<>();

	/** userId = null 이면 일치하는 회원이 없는 가짜 기록 (어떤 번호를 넣어도 틀림) */
	private record Pending(Long userId, String code, Instant expiresAt) {
	}

	public void request(String email, String phone) {
		String key = key(email, phone);
		phoneCodeLimiter.acquireRequest(key);

		User user = userRepository.findByEmailIgnoreCase(email.trim())
				.filter(User::isActive)
				.filter(User::isPhoneVerified)
				.filter(u -> digits(u.getPhone()).equals(digits(phone)))
				.orElse(null);
		String code = String.format("%06d", random.nextInt(1_000_000));
		Instant now = Instant.now();
		pendingByKey.put(key, new Pending(user == null ? null : user.getUserId(), code, now.plus(TTL)));
		if (pendingByKey.size() > PURGE_THRESHOLD) {
			pendingByKey.values().removeIf(p -> now.isAfter(p.expiresAt()));
		}
		if (user != null) {
			log.info("[문자 발송 흉내] 비밀번호 재설정 인증번호 {} → {}", code, mask(phone));
		}
	}

	@Transactional
	public void confirm(String email, String phone, String code, String newPassword) {
		String key = key(email, phone);
		phoneCodeLimiter.checkNotLocked(key);
		Pending pending = pendingByKey.get(key);
		if (pending == null) {
			throw BusinessException.badRequest("인증번호를 먼저 요청해 주세요.");
		}
		if (Instant.now().isAfter(pending.expiresAt())) {
			pendingByKey.remove(key);
			throw BusinessException.badRequest("인증번호가 만료되었습니다.");
		}
		if (pending.userId() == null || !pending.code().equals(code)) {
			if (phoneCodeLimiter.recordWrong(key)) {
				pendingByKey.remove(key);
				throw PhoneCodeLimiter.locked();
			}
			throw BusinessException.badRequest("인증번호가 올바르지 않습니다.");
		}
		pendingByKey.remove(key);
		phoneCodeLimiter.clearWrong(key);

		User user = userRepository.findById(pending.userId())
				.filter(User::isActive)
				.orElseThrow(() -> BusinessException.forbidden("이용할 수 없는 계정입니다."));
		user.changePassword(passwordEncoder.encode(newPassword));
		// 로그인 실패로 잠겨 있었어도 새 비밀번호로 바로 로그인할 수 있게
		loginAttemptLimiter.reset(LoginAttemptLimiter.accountKey(user.getUserId()));
	}

	private static String key(String email, String phone) {
		return "reset:" + email.trim().toLowerCase(Locale.ROOT) + "|" + digits(phone);
	}

	private static String digits(String phone) {
		return phone == null ? "" : phone.replaceAll("[^0-9]", "");
	}

	/** 로그에 번호 전체를 남기지 않음: 010-****-1234 */
	private static String mask(String phone) {
		String d = digits(phone);
		return d.length() < 8 ? "****" : d.substring(0, 3) + "-****-" + d.substring(d.length() - 4);
	}
}
