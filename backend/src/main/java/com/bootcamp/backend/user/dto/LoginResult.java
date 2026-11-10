package com.bootcamp.backend.user.dto;

/**
 * 서비스 → 컨트롤러 전달용 (응답 본문 아님).
 * accessToken 은 컨트롤러가 httpOnly 쿠키로 내려 주고(C3), 본문에는 response 만 나감.
 */
public record LoginResult(String accessToken, LoginResponse response) {
}
