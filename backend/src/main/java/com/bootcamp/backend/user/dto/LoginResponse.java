package com.bootcamp.backend.user.dto;

import com.bootcamp.backend.user.entity.UserType;

/**
 * 로그인 성공 응답 본문. 토큰은 여기 없고 httpOnly 쿠키(access_token)로 내려감 (C3).
 * 프론트는 userType 으로 첫 화면을 고릅니다. 모양은 GET /api/users/me 의 같은 칸과 같음.
 */
public record LoginResponse(Long userId, String email, String name, UserType userType) {
}
