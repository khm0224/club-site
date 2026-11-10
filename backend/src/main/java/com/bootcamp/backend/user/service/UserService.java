package com.bootcamp.backend.user.service;

import com.bootcamp.backend.user.dto.MyInfoUpdateRequest;

import com.bootcamp.backend.user.dto.UserResponse;

public interface UserService {

	UserResponse getMe(Long userId);

	UserResponse updateMe(Long userId, MyInfoUpdateRequest request);

	void changeDrivable(Long userId, boolean drivable);

	/** 로그아웃 (S5): token_version + 1 → 이 계정의 모든 기기 토큰이 무효 */
	void logout(Long userId);
}
