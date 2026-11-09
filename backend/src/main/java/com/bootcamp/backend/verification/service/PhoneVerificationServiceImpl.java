package com.bootcamp.backend.verification.service;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.util.Names;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.repository.UserRepository;
import com.bootcamp.backend.verification.dto.PhoneCodeResponse;
import com.bootcamp.backend.verification.dto.PhoneConfirmResponse;
import com.bootcamp.backend.verification.verifier.IdentityVerifier;

import lombok.RequiredArgsConstructor;

/**
 * 인증번호는 DB 에 저장하지 않고 서버 메모리에 3분 보관합니다 (서버를 다시 켜면 사라짐 → 다시 요청).
 * 계정당 진행 중인 인증번호는 1개 (다시 요청하면 이전 번호는 무효).
 */
@Service
@RequiredArgsConstructor
public class PhoneVerificationServiceImpl implements PhoneVerificationService {

	private static final Duration TTL = Duration.ofMinutes(3);
	private static final int MAX_ATTEMPTS = 5;

	private final IdentityVerifier identityVerifier;
	private final UserRepository userRepository;

	private final SecureRandom random = new SecureRandom();
	private final Map<Long, Pending> pendingByUser = new ConcurrentHashMap<>();

	/** 진행 중인 인증번호 */
	private record Pending(String phoneDigits, String code, Instant expiresAt, int attempts) {

		Pending failedOnce() {
			return new Pending(phoneDigits, code, expiresAt, attempts + 1);
		}
	}

	@Override
	public PhoneCodeResponse requestCode(Long userId, String phone) {
		if (identityVerifier.findName(phone).isEmpty()) {
			throw BusinessException.notFound("등록되지 않은 휴대폰 번호입니다.");
		}
		String code = String.format("%06d", random.nextInt(1_000_000));
		pendingByUser.put(userId, new Pending(digits(phone), code, Instant.now().plus(TTL), 0));
		return new PhoneCodeResponse((int) TTL.toSeconds(), code);
	}

	@Override
	@Transactional
	public PhoneConfirmResponse confirm(Long userId, String phone, String code) {
		Pending pending = pendingByUser.get(userId);
		if (pending == null || !pending.phoneDigits().equals(digits(phone))) {
			throw BusinessException.badRequest("인증번호를 먼저 요청해 주세요.");
		}
		if (Instant.now().isAfter(pending.expiresAt())) {
			pendingByUser.remove(userId);
			throw BusinessException.badRequest("인증번호가 만료되었습니다.");
		}
		if (!pending.code().equals(code)) {
			Pending next = pending.failedOnce();
			if (next.attempts() >= MAX_ATTEMPTS) {
				pendingByUser.remove(userId);
				throw BusinessException.badRequest("인증번호를 " + MAX_ATTEMPTS + "번 틀렸습니다. 다시 요청해 주세요.");
			}
			pendingByUser.put(userId, next);
			throw BusinessException.badRequest("인증번호가 올바르지 않습니다.");
		}
		pendingByUser.remove(userId);

		User user = userRepository.findById(userId)
				.orElseThrow(() -> BusinessException.notFound("회원 정보를 찾을 수 없습니다."));
		String ownerName = identityVerifier.findName(phone)
				.orElseThrow(() -> BusinessException.notFound("등록되지 않은 휴대폰 번호입니다."));
		if (!Names.same(ownerName, user.getName())) {
			throw BusinessException.badRequest("가입한 이름과 휴대폰 명의자가 다릅니다.");
		}
		user.verifyPhone(phone);
		return new PhoneConfirmResponse(true, ownerName);
	}

	private static String digits(String phone) {
		return phone.replaceAll("[^0-9]", "");
	}
}
