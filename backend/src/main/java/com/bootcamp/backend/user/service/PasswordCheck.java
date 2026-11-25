package com.bootcamp.backend.user.service;

import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.user.entity.User;

import lombok.RequiredArgsConstructor;

/**
 * 로그인한 뒤 현재 비밀번호를 다시 확인하는 곳(비밀번호 변경 · 탈퇴 · 이메일 변경)의 틀린 횟수 제한 (보안 14-9).
 * - 로그인 토큰만 가진 사람(남이 잠깐 쓴 화면 등)이 비밀번호를 계속 넣어 보며 알아내지 못하게
 * - 규칙은 로그인 실패 제한과 같음: 15분 안에 5번 틀리면 15분 잠금 (429). 맞히면 초기화
 * - 회원 번호 기준으로 로그인 실패와 따로 셈 (그래서 LoginAttemptLimiter 를 공유하지 않고 따로 하나 만듦)
 * - 틀리면 400 (401 이면 화면이 로그인 화면으로 튕기므로, 기존 비밀번호 변경 · 탈퇴와 같은 이유)
 */
@Component
@RequiredArgsConstructor
public class PasswordCheck {

	static final String LOCKED = "비밀번호를 여러 번 틀렸습니다. 15분 후 다시 시도해 주세요.";

	private final PasswordEncoder passwordEncoder;
	private final LoginAttemptLimiter attempts = new LoginAttemptLimiter();

	/** 현재 비밀번호가 맞으면 그냥 돌아감. 틀리면 400(wrongMessage), 잠겼으면 429 */
	public void confirm(User user, String rawPassword, String wrongMessage) {
		String key = String.valueOf(user.getUserId());
		if (attempts.isLocked(key)) {
			throw new BusinessException(HttpStatus.TOO_MANY_REQUESTS, LOCKED);
		}
		if (rawPassword == null || !passwordEncoder.matches(rawPassword, user.getPasswordHash())) {
			if (attempts.recordFailure(key)) {
				throw new BusinessException(HttpStatus.TOO_MANY_REQUESTS, LOCKED);
			}
			throw BusinessException.badRequest(wrongMessage);
		}
		attempts.reset(key);
	}
}
