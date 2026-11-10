package com.bootcamp.backend.common.security;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;

import javax.crypto.SecretKey;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.bootcamp.backend.user.entity.UserType;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;

/** JWT 발급/검증. 시크릿 키는 application.properties(app.jwt.secret → 환경변수 JWT_SECRET)에서 읽습니다. */
@Component
public class JwtProvider {

	private final SecretKey key;
	private final long accessTokenMinutes;

	public JwtProvider(@Value("${app.jwt.secret}") String secret,
			@Value("${app.jwt.access-token-minutes}") long accessTokenMinutes) {
		if (secret.getBytes(StandardCharsets.UTF_8).length < 32) {
			throw new IllegalStateException("app.jwt.secret 은 32바이트 이상이어야 합니다.");
		}
		this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
		this.accessTokenMinutes = accessTokenMinutes;
	}

	/** tokenVersion = 발급 시점의 users.token_version (S5). 필터가 요청마다 DB 값과 비교 → 다르면 401 */
	public String createAccessToken(Long userId, String email, UserType userType, int tokenVersion) {
		Instant now = Instant.now();
		return Jwts.builder()
				.subject(String.valueOf(userId))
				.claim("email", email)
				.claim("userType", userType.name())
				.claim("ver", tokenVersion)
				.issuedAt(Date.from(now))
				.expiration(Date.from(now.plus(accessTokenMinutes, ChronoUnit.MINUTES)))
				.signWith(key)
				.compact();
	}

	/** 토큰이 유효하면 LoginUser, 아니면 JwtException(만료·위조 · ver 없는 옛 토큰 등) */
	public LoginUser parse(String token) {
		try {
			Claims claims = Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload();
			if (!(claims.get("ver") instanceof Number ver)) {
				throw new JwtException("토큰 버전이 없습니다.");
			}
			return new LoginUser(
					Long.valueOf(claims.getSubject()),
					claims.get("email", String.class),
					UserType.valueOf(claims.get("userType", String.class)),
					ver.intValue());
		} catch (IllegalArgumentException e) {
			throw new JwtException("잘못된 토큰입니다.", e);
		}
	}
}
