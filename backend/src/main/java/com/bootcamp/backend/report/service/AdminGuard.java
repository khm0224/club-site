package com.bootcamp.backend.report.service;

import org.springframework.stereotype.Component;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.entity.UserStatus;
import com.bootcamp.backend.user.repository.UserRepository;

import lombok.RequiredArgsConstructor;

/**
 * 남의 계정을 바꾸는 관리자 작업(신고 처리 · 제재 · 제재 취소)이 실행 직전에 부르는 확인 (02 SD3 ③).
 * 관리자 판정이 토큰의 역할 글자(2시간 유효)라서, 관리자 표시를 내린 뒤에도 옛 토큰이 살아 있을 수 있음 → DB 에서 지금 값을 다시 읽음.
 * 요청마다가 아니라 이 작업들에서만 부름.
 */
@Component
@RequiredArgsConstructor
public class AdminGuard {

	private final UserRepository userRepository;

	/** 지금 DB 에서 이용 중인 관리자인지 확인하고 그 사람을 돌려줌. 아니면 403 */
	public User requireAdmin(Long userId) {
		User u = userRepository.findById(userId).orElse(null);
		if (u == null || !u.isPlatformAdmin() || u.getStatus() != UserStatus.ACTIVE) {
			throw BusinessException.forbidden("관리자만 할 수 있습니다.");
		}
		return u;
	}
}
