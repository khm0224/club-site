package com.bootcamp.backend.common.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * 로그인 토큰 쿠키 (C3). 화면 스크립트가 읽을 수 없는 httpOnly 쿠키로 내려 줍니다.
 * access_token=<JWT>; HttpOnly; SameSite=Lax; Path=/api; Max-Age=토큰 유효시간 (+ https 요청이면 Secure)
 * - Secure 는 요청이 https 일 때만 붙임: http://localhost 개발 · Postman 에서도 쿠키가 실리게.
 *   배포에서 TLS 를 프록시가 끝내면 server.forward-headers-strategy 를 켜야 https 로 인식
 * - 지울 때는 같은 이름 · 경로에 Max-Age=0
 */
@Component
public class AuthCookie {

	public static final String NAME = "access_token";

	private final long maxAgeSeconds;

	public AuthCookie(@Value("${app.jwt.access-token-minutes}") long accessTokenMinutes) {
		this.maxAgeSeconds = accessTokenMinutes * 60;
	}

	/** 로그인 · 비밀번호 변경 성공: 새 토큰으로 덮어씀 */
	public void write(HttpServletRequest request, HttpServletResponse response, String token) {
		response.addHeader(HttpHeaders.SET_COOKIE, build(request, token, maxAgeSeconds));
	}

	/** 로그아웃 · 탈퇴 · 못 쓰는 토큰(401): 쿠키 삭제 */
	public void clear(HttpServletRequest request, HttpServletResponse response) {
		response.addHeader(HttpHeaders.SET_COOKIE, build(request, "", 0));
	}

	/** 요청의 토큰 쿠키 값. 없으면 null */
	public String read(HttpServletRequest request) {
		Cookie[] cookies = request.getCookies();
		if (cookies == null) {
			return null;
		}
		for (Cookie c : cookies) {
			if (NAME.equals(c.getName()) && c.getValue() != null && !c.getValue().isBlank()) {
				return c.getValue();
			}
		}
		return null;
	}

	private static String build(HttpServletRequest request, String value, long maxAgeSeconds) {
		return ResponseCookie.from(NAME, value)
				.httpOnly(true)
				.secure(request.isSecure())
				.sameSite("Lax")
				.path("/api")
				.maxAge(maxAgeSeconds)
				.build()
				.toString();
	}
}
