package com.bootcamp.backend.user.dto;

import com.bootcamp.backend.user.entity.UserType;

/** 로그인 성공 응답. 프론트는 accessToken 을 쿠키에 저장하고 userType 으로 첫 화면을 고릅니다. */
public record LoginResponse(String accessToken, Long userId, String email, String name, UserType userType) {
}
