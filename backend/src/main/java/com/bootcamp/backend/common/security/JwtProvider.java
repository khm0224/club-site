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
	private final long refreshBeforeExpiryMinutes;

	public JwtProvider(@Value("${app.jwt.secret}") String secret,
			@Value("${app.jwt.access-token-minutes}") long accessTokenMinutes,
			@Value("${app.jwt.refresh-before-expiry-minutes:0}") long refreshBeforeExpiryMinutes) {
		if (secret.getBytes(StandardCharsets.UTF_8).length < 32) {
			throw new IllegalStateException("app.jwt.secret 은 32바이트 이상이어야 합니다.");
		}
		this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
		this.accessTokenMinutes = accessTokenMinutes;
		this.refreshBeforeExpiryMinutes = refreshBeforeExpiryMinutes;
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

	/**
	 * 로그인 시간 연장: 남은 시간이 refreshBeforeExpiryMinutes 보다 적으면 같은 사용자 · 같은 토큰 버전으로 새 토큰(다시 accessTokenMinutes)을 줌.
	 * 아직 넉넉하거나 연장을 껐으면(0) null. 부르는 쪽이 이미 검증한 토큰이라 버전은 그대로 이어짐 → 다른 곳 로그인 · 로그아웃으로 올라간 버전은 그대로 막힘
	 */
	public String refreshedToken(String token, LoginUser user) {
		if (refreshBeforeExpiryMinutes <= 0) {
			return null;
		}
		try {
			Date expiresAt = Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload().getExpiration();
			if (expiresAt.toInstant().isBefore(Instant.now().plus(refreshBeforeExpiryMinutes, ChronoUnit.MINUTES))) {
				return createAccessToken(user.userId(), user.email(), user.userType(), user.tokenVersion());
			}
		} catch (JwtException | IllegalArgumentException e) {
			// 방금 검증한 토큰이라 여기로 오지 않음. 오더라도 연장만 건너뜀
		}
		return null;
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
