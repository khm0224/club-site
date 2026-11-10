package com.bootcamp.backend.user.service;

import com.bootcamp.backend.user.dto.LoginResponse;
import com.bootcamp.backend.user.dto.MyInfoUpdateRequest;
import com.bootcamp.backend.user.dto.PasswordChangeRequest;
import com.bootcamp.backend.user.dto.UserResponse;

public interface UserService {

	UserResponse getMe(Long userId);

	UserResponse updateMe(Long userId, MyInfoUpdateRequest request);

	void changeDrivable(Long userId, boolean drivable);

	/** 로그아웃 (S5): token_version + 1 → 이 계정의 모든 기기 토큰이 무효 */
	void logout(Long userId);

	/** 비밀번호 변경 (S3): 현재 비밀번호 확인 → 저장 → token_version + 1 → 지금 화면용 새 토큰 */
	LoginResponse changePassword(Long userId, PasswordChangeRequest request);
}
