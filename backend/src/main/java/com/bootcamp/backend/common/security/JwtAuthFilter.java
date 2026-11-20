package com.bootcamp.backend.common.security;

import java.io.IOException;
import java.util.List;

import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.user.entity.UserStatus;
import com.bootcamp.backend.user.repository.UserRepository;
import com.bootcamp.backend.user.repository.UserRepository.TokenState;

import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;

/**
 * 요청마다 로그인 토큰을 확인합니다 (C3).
 * - 토큰 위치: Authorization: Bearer <토큰> 헤더가 있으면 그것, 없으면 httpOnly 쿠키 access_token
 *   화면은 쿠키만 씀. 헤더는 Postman · 테스트용 (직접 적어 보낸 값이 저장돼 있던 쿠키보다 우선)
 * - 토큰이 없으면 그냥 통과 (권한이 필요한 API는 SecurityConfig 에서 401 처리)
 * - 토큰이 잘못됐거나 만료됐으면 401 JSON 응답
 * - S5: users 의 token_version · status 를 읽어 토큰 ver 와 다르거나 ACTIVE 가 아니면 401
 *   (로그아웃 · 비밀번호 변경 · 재설정 · 탈퇴 · 새 로그인(app.auth.single-session) 때 버전이 올라가 그 전 토큰이 모두 막힘)
 * - 로그인 시간 연장: 쿠키 토큰의 남은 시간이 app.jwt.refresh-before-expiry-minutes 보다 적으면 새 토큰 쿠키를 내려 줌 (활동 중이면 계속 이어짐)
 */
@RequiredArgsConstructor
public class JwtAuthFilter extends OncePerRequestFilter {

	private final JwtProvider jwtProvider;
	private final UserRepository userRepository;
	private final AuthCookie authCookie;

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {

		String bearer = bearerToken(request);
		boolean fromCookie = bearer == null;
		String token = fromCookie ? authCookie.read(request) : bearer;
		if (token == null) {
			chain.doFilter(request, response);
			return;
		}

		LoginUser loginUser;
		try {
			loginUser = jwtProvider.parse(token);
		} catch (ExpiredJwtException e) {
			writeUnauthorized(request, response, fromCookie, "로그인이 만료되었습니다. 다시 로그인해 주세요.", "TOKEN_EXPIRED");
			return;
		} catch (JwtException e) {
			writeUnauthorized(request, response, fromCookie, "유효하지 않은 토큰입니다.", "INVALID_TOKEN");
			return;
		}

		TokenState state = userRepository.findTokenStateByUserId(loginUser.userId()).orElse(null);
		if (state == null || state.getStatus() != UserStatus.ACTIVE) {
			writeUnauthorized(request, response, fromCookie, "이용할 수 없는 계정입니다.", "ACCOUNT_UNAVAILABLE");
			return;
		}
		if (state.getTokenVersion() != loginUser.tokenVersion()) {
			writeUnauthorized(request, response, fromCookie, "다른 곳에서 로그인했거나 로그아웃 · 계정 보안 변경으로 로그인이 해제되었습니다.", "TOKEN_VERSION_CHANGED");
			return;
		}

		// 로그인 시간 연장: 화면(쿠키)으로 쓰는 중이고 남은 시간이 적으면 쿠키를 새 토큰으로 갈아 끼움 (헤더 토큰 = Postman · 테스트는 그대로)
		if (fromCookie) {
			String refreshed = jwtProvider.refreshedToken(token, loginUser);
			if (refreshed != null) {
				authCookie.write(request, response, refreshed);
			}
		}

		var authority = new SimpleGrantedAuthority("ROLE_" + loginUser.userType().name());
		var authentication = new UsernamePasswordAuthenticationToken(loginUser, null, List.of(authority));
		SecurityContextHolder.getContext().setAuthentication(authentication);
		chain.doFilter(request, response);
	}

	@Override
	protected boolean shouldNotFilter(HttpServletRequest request) {
		return request.getRequestURI().startsWith("/api/auth/");
	}

	/** Authorization: Bearer <토큰> 의 토큰. 없으면 null */
	public static String bearerToken(HttpServletRequest request) {
		String header = request.getHeader(HttpHeaders.AUTHORIZATION);
		return header != null && header.startsWith("Bearer ") ? header.substring(7) : null;
	}

	/** 401 + 못 쓰는 토큰 쿠키는 지움 (화면 스크립트는 httpOnly 쿠키를 못 지우므로 서버가) */
	private void writeUnauthorized(HttpServletRequest request, HttpServletResponse response, boolean fromCookie,
			String message, String reason) throws IOException {
		if (fromCookie) {
			authCookie.clear(request, response);
		}
		response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
		response.setContentType(MediaType.APPLICATION_JSON_VALUE);
		response.setCharacterEncoding("UTF-8");
		response.getWriter().write(ApiResponse.authFailJson(message, reason));
	}
}
