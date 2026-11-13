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
 * 재요청 간격 · 횟수, 틀린 횟수 잠금(S2)은 PhoneCodeLimiter.
 */
@Service
@RequiredArgsConstructor
public class PhoneVerificationServiceImpl implements PhoneVerificationService {

	private static final Duration TTL = Duration.ofMinutes(3);
	static final String NAME_MISMATCH = "가입한 이름과 휴대폰 명의자가 다릅니다.";

	private final IdentityVerifier identityVerifier;
	private final UserRepository userRepository;
	private final PhoneCodeLimiter phoneCodeLimiter;

	private final SecureRandom random = new SecureRandom();
	private final Map<Long, Pending> pendingByUser = new ConcurrentHashMap<>();

	/** 진행 중인 인증번호 */
	private record Pending(String phoneDigits, String code, Instant expiresAt) {
	}

	@Override
	public PhoneCodeResponse requestCode(Long userId, String phone) {
		// 이미 연락처가 저장된 계정은 그 번호만 인증할 수 있음 (다른 번호로 인증되면서 연락처가 몰래 바뀌는 것을 막음)
		User user = userRepository.findById(userId)
				.orElseThrow(() -> BusinessException.notFound("회원 정보를 찾을 수 없습니다."));
		requireOwnNumber(user, phone);
		// 번호 오타 · 명의자 다름은 횟수 · 60초 대기에 넣지 않음 (문자가 나가지 않으니까)
		String ownerName = identityVerifier.findName(phone)
				.orElseThrow(() -> BusinessException.notFound("등록되지 않은 휴대폰 번호입니다."));
		// 명의자가 회원 이름과 다르면 문자를 보내지 않음. 안 막으면 연락처가 비어 있는 계정이 남의 번호로 인증번호를 받을 수 있음
		// (확인 단계에서 막히긴 하지만 그 사람 휴대폰으로 문자가 나감). 실제 본인인증도 이름 · 번호를 먼저 맞춰 본 뒤 보냄
		if (!Names.same(ownerName, user.getName())) {
			throw BusinessException.badRequest(NAME_MISMATCH);
		}
		phoneCodeLimiter.acquireRequest(limitKey(userId));
		String code = String.format("%06d", random.nextInt(1_000_000));
		pendingByUser.put(userId, new Pending(digits(phone), code, Instant.now().plus(TTL)));
		return new PhoneCodeResponse((int) TTL.toSeconds(), (int) PhoneCodeLimiter.RESEND_WAIT.toSeconds(), code);
	}

	@Override
	@Transactional
	public PhoneConfirmResponse confirm(Long userId, String phone, String code) {
		String limitKey = limitKey(userId);
		phoneCodeLimiter.checkNotLocked(limitKey);
		Pending pending = pendingByUser.get(userId);
		if (pending == null || !pending.phoneDigits().equals(digits(phone))) {
			throw BusinessException.badRequest("인증번호를 먼저 요청해 주세요.");
		}
		if (Instant.now().isAfter(pending.expiresAt())) {
			pendingByUser.remove(userId);
			throw BusinessException.badRequest("인증번호가 만료되었습니다.");
		}
		if (!pending.code().equals(code)) {
			// 틀린 횟수는 재요청해도 이어서 셈 (S2)
			if (phoneCodeLimiter.recordWrong(limitKey)) {
				pendingByUser.remove(userId);
				throw PhoneCodeLimiter.locked();
			}
			throw BusinessException.badRequest("인증번호가 올바르지 않습니다.");
		}
		pendingByUser.remove(userId);
		phoneCodeLimiter.clearWrong(limitKey);

		User user = userRepository.findById(userId)
				.orElseThrow(() -> BusinessException.notFound("회원 정보를 찾을 수 없습니다."));
		requireOwnNumber(user, phone); // 인증번호를 받은 뒤 연락처가 바뀌었을 수도 있으므로 한 번 더
		String ownerName = identityVerifier.findName(phone)
				.orElseThrow(() -> BusinessException.notFound("등록되지 않은 휴대폰 번호입니다."));
		if (!Names.same(ownerName, user.getName())) { // 인증번호를 받은 뒤 이름을 바꿨을 수도 있으므로 한 번 더
			throw BusinessException.badRequest(NAME_MISMATCH);
		}
		user.verifyPhone(phone);
		return new PhoneConfirmResponse(true, ownerName);
	}

	/**
	 * 본인인증은 "내 연락처"를 확인하는 것. 계정에 연락처가 이미 있으면 같은 번호여야 하고(번호를 바꾸려면 내 정보 수정에서 —
	 * 바꾸면 인증이 초기화됨), 아직 없는 계정(가입 때 안 넣음)만 인증하면서 그 번호가 연락처로 저장됨
	 */
	private static void requireOwnNumber(User user, String phone) {
		String saved = user.getPhone();
		if (saved != null && !saved.isBlank() && !digits(saved).equals(digits(phone))) {
			throw BusinessException.badRequest("내 정보에 등록된 연락처(" + saved
					+ ")와 다른 번호입니다. 번호를 바꾸려면 내 정보에서 연락처를 먼저 수정해 주세요.");
		}
	}

	private static String limitKey(Long userId) {
		return "verify:" + userId;
	}

	private static String digits(String phone) {
		return phone.replaceAll("[^0-9]", "");
	}
}
