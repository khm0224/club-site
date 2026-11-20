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
	 * 검증한 토큰의 만료 시각과, 필요하면 연장한 새 토큰 (한 번 읽어서 둘 다).
	 * refreshedToken = 연장한 새 토큰(같은 사용자 · 같은 토큰 버전, 다시 accessTokenMinutes). 연장하지 않으면 null
	 * expiresAt = 지금 쓰는 토큰의 만료 시각 (연장했으면 새 토큰의 것). remainingMinutesBefore = 연장 전 남은 분
	 */
	public record TokenCheck(String refreshedToken, Instant expiresAt, long remainingMinutesBefore) {
	}

	/**
	 * 로그인 시간 연장: allowRefresh 이고 남은 시간이 refreshBeforeExpiryMinutes 보다 적으면 새 토큰을 줌 (연장을 껐으면(0) 안 줌).
	 * allowRefresh = 화면(쿠키) 요청이고 화면이 "한참 입력 없음"이라고 알리지 않았을 때만 true. 부르는 쪽이 이미 검증한 토큰이라 버전은 그대로 이어짐
	 * → 다른 곳 로그인 · 로그아웃으로 올라간 버전은 연장돼도 계속 막힘
	 */
	public TokenCheck check(String token, LoginUser user, boolean allowRefresh) {
		try {
			Date expiration = Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload().getExpiration();
			if (expiration == null) {
				return new TokenCheck(null, null, 0); // 만료 시각 없는 토큰: 연장 · 기록만 건너뜀
			}
			Instant expiresAt = expiration.toInstant();
			Instant now = Instant.now();
			long left = Math.max(0, java.time.Duration.between(now, expiresAt).toMinutes());
			if (allowRefresh && refreshBeforeExpiryMinutes > 0 && expiresAt.isBefore(now.plus(refreshBeforeExpiryMinutes, ChronoUnit.MINUTES))) {
				String renewed = createAccessToken(user.userId(), user.email(), user.userType(), user.tokenVersion());
				return new TokenCheck(renewed, now.plus(accessTokenMinutes, ChronoUnit.MINUTES), left);
			}
			return new TokenCheck(null, expiresAt, left);
		} catch (JwtException | IllegalArgumentException e) {
			// 방금 검증한 토큰이라 여기로 오지 않음. 오더라도 연장 · 기록만 건너뜀
			return new TokenCheck(null, null, 0);
		}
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
