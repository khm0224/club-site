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

import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;

/**
 * 요청마다 Authorization: Bearer <토큰> 을 확인합니다.
 * - 토큰이 없으면 그냥 통과 (권한이 필요한 API는 SecurityConfig 에서 401 처리)
 * - 토큰이 잘못됐거나 만료됐으면 401 JSON 응답
 */
@RequiredArgsConstructor
public class JwtAuthFilter extends OncePerRequestFilter {

	private final JwtProvider jwtProvider;

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {

		String header = request.getHeader(HttpHeaders.AUTHORIZATION);
		if (header == null || !header.startsWith("Bearer ")) {
			chain.doFilter(request, response);
			return;
		}

		try {
			LoginUser loginUser = jwtProvider.parse(header.substring(7));
			var authority = new SimpleGrantedAuthority("ROLE_" + loginUser.userType().name());
			var authentication = new UsernamePasswordAuthenticationToken(loginUser, null, List.of(authority));
			SecurityContextHolder.getContext().setAuthentication(authentication);
		} catch (ExpiredJwtException e) {
			writeUnauthorized(response, "로그인이 만료되었습니다. 다시 로그인해 주세요.");
			return;
		} catch (JwtException e) {
			writeUnauthorized(response, "유효하지 않은 토큰입니다.");
			return;
		}

		chain.doFilter(request, response);
	}
	
	@Override
	protected boolean shouldNotFilter(HttpServletRequest request) {
		return request.getRequestURI().startsWith("/api/auth/");
	}

	private void writeUnauthorized(HttpServletResponse response, String message) throws IOException {
		response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
		response.setContentType(MediaType.APPLICATION_JSON_VALUE);
		response.setCharacterEncoding("UTF-8");
		response.getWriter().write(ApiResponse.failJson(message));
	}
}
