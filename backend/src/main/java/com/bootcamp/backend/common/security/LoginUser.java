package com.bootcamp.backend.common.security;

import com.bootcamp.backend.user.entity.UserType;

/**
 * JWT 에서 꺼낸 로그인 사용자 정보.
 * 컨트롤러에서 @AuthenticationPrincipal LoginUser loginUser 로 받습니다.
 * tokenVersion = 토큰의 ver (발급 시점 users.token_version, S5)
 */
public record LoginUser(Long userId, String email, UserType userType, int tokenVersion) {
}
