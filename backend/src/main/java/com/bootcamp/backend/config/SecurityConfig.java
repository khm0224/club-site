package com.bootcamp.backend.config;

import java.util.Arrays;
import java.util.List;
import java.util.Set;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.AuthCookie;
import com.bootcamp.backend.common.security.JwtAuthFilter;
import com.bootcamp.backend.common.security.TokenSessionLog;
import com.bootcamp.backend.common.security.JwtProvider;
import com.bootcamp.backend.user.repository.UserRepository;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;

/**
 * 인증·권한 설정 (A 담당)
 * 허용 경로를 추가할 때는 A에게 요청하거나 PR에 적어 주세요.
 */
@Configuration
@RequiredArgsConstructor
public class SecurityConfig {

	private static final Set<String> CSRF_SAFE_METHODS = Set.of("GET", "HEAD", "OPTIONS", "TRACE");
	private static final String CSRF_MESSAGE = "요청을 확인하지 못했습니다. 새로고침한 뒤 다시 시도해 주세요.";

	private final JwtProvider jwtProvider;
	private final UserRepository userRepository;
	private final AuthCookie authCookie;
	private final TokenSessionLog tokenSessionLog;

	@Value("${app.cors.allowed-origins}")
	private String allowedOrigins;

	@Bean
	public PasswordEncoder passwordEncoder() {
		return new BCryptPasswordEncoder();
	}

	@Bean
	public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
		http.cors(cors -> cors.configurationSource(corsConfigurationSource()));
		// C3: 토큰이 쿠키로 오므로 CSRF 방어를 켬.
		// spa(): XSRF-TOKEN 쿠키(스크립트가 읽을 수 있음)를 주고, 화면이 그 값을 X-XSRF-TOKEN 헤더로 돌려보냄
		http.csrf(csrf -> csrf.spa().requireCsrfProtectionMatcher(SecurityConfig::needsCsrfCheck));
		http.formLogin(form -> form.disable());
		http.httpBasic(basic -> basic.disable());
		http.sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS));

		http.authorizeHttpRequests(auth -> auth
				.requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
				// 회원 · 인증 (A)
				.requestMatchers("/api/auth/**").permitAll()
				// 약관 · 개인정보 원문 (S4): 가입 전에 읽어야 하므로 비로그인도
				.requestMatchers(HttpMethod.GET, "/api/policies/**").permitAll()
				// 착불 청구 링크 (fee 브랜치): 물건을 받은 회사는 회원이 아님 → 추측 못 하는 토큰으로만 읽기
				.requestMatchers(HttpMethod.GET, "/api/public/payments/*").permitAll()
				// 회원 인증: 본인인증(/phone/**)은 로그인한 누구나 (anyRequest), 기사 · 회사 인증은 유형별
				.requestMatchers("/api/verifications/driver").hasRole("DRIVER")
				.requestMatchers("/api/verifications/company").hasRole("COMPANY")
				// 요금 미리 계산은 비로그인도 가능 (B)
				.requestMatchers(HttpMethod.POST, "/api/requests/estimate").permitAll()
				// 배차 · 기사 (C)
				.requestMatchers("/api/requests/open/**").hasRole("DRIVER")
				.requestMatchers("/api/vehicles/**", "/api/drivers/**").hasRole("DRIVER")
				.requestMatchers(HttpMethod.POST, "/api/requests/*/applications").hasRole("DRIVER")
				.requestMatchers("/api/applications/me", "/api/applications/*/withdraw").hasRole("DRIVER")
				// P3-4 화주 지원자 선정 · 거절 (목록 GET /api/requests/{id}/applications 은 아래 /api/requests/** COMPANY)
				.requestMatchers(HttpMethod.POST, "/api/applications/*/select", "/api/applications/*/reject")
				.hasRole("COMPANY")
				// 운송 진행 · 내역 (D)
				.requestMatchers("/api/assignments/**").hasRole("DRIVER")
				// 정산 (D, P6-1): 기사 내 정산 / 관리자 정산 관리
				.requestMatchers("/api/settlements/**").hasRole("DRIVER")
				.requestMatchers("/api/admin/**").hasRole("ADMIN")
				// 운송 요청 · 회사 (B)
                .requestMatchers(HttpMethod.GET,"/api/requests/*/vehicle-loan").hasAnyRole("COMPANY","DRIVER")
                .requestMatchers(HttpMethod.POST,"/api/requests/*/vehicle-loan/start","/api/requests/*/vehicle-loan/report").hasRole("DRIVER")
				.requestMatchers("/api/requests/**").hasRole("COMPANY")
				// 운송사 ADMIN 의 소속 기사 승인 · 거절 (P3-8). 회사 ADMIN 역할은 서비스에서 확인
				.requestMatchers("/api/companies/**").hasRole("COMPANY")
				// 정기 배송 규칙 (P5, 화주)
				.requestMatchers("/api/recurring/**").hasRole("COMPANY")
				// 정기 운송 우선 기사 제안 (P5-4, 기사)
				.requestMatchers("/api/offers/**").hasRole("DRIVER")
				// 신고 접수 (3차 C1): 화주 · 기사만. 관리자 처리는 /api/admin/**
				.requestMatchers("/api/reports/**", "/api/sanctions/**").hasAnyRole("COMPANY", "DRIVER")
				// 관리자 (P5-2 정기 배송 생성 실행)
				.requestMatchers("/api/admin/**").hasRole("ADMIN")
				.anyRequest().authenticated());

		http.exceptionHandling(ex -> ex
				.authenticationEntryPoint((req, res, e) -> writeJson(res, HttpServletResponse.SC_UNAUTHORIZED, "로그인이 필요합니다."))
				.accessDeniedHandler((req, res, e) -> writeJson(res, HttpServletResponse.SC_FORBIDDEN,
						e instanceof CsrfException ? CSRF_MESSAGE : "권한이 없습니다.")));

		http.addFilterBefore(new JwtAuthFilter(jwtProvider, userRepository, authCookie, tokenSessionLog),
				UsernamePasswordAuthenticationFilter.class);
		return http.build();
	}

	/**
	 * CSRF 검사 대상: 값을 바꾸는 요청(POST · PATCH · PUT · DELETE) 중 **토큰 쿠키로 로그인한 요청**.
	 * - 쿠키는 브라우저가 자동으로 붙이므로 다른 사이트가 몰래 보낸 요청일 수 있음 → X-XSRF-TOKEN 헤더 필수
	 * - Authorization 헤더로 온 요청은 검사 안 함: 다른 사이트는 이 헤더를 붙일 수 없음 (Postman · 테스트용)
	 * - 쿠키도 헤더도 없는 요청(가입 · 요금 계산)은 훔쳐 쓸 로그인이 없어서 검사 안 함
	 * - /api/auth/** 는 토큰 쿠키를 아예 안 봄 (JwtAuthFilter 가 건너뜀) → 검사 안 함
	 */
	private static boolean needsCsrfCheck(HttpServletRequest request) {
		if (CSRF_SAFE_METHODS.contains(request.getMethod()) || request.getRequestURI().startsWith("/api/auth/")) {
			return false;
		}
		if (JwtAuthFilter.bearerToken(request) != null) {
			return false;
		}
		Cookie[] cookies = request.getCookies();
		return cookies != null && Arrays.stream(cookies).anyMatch(c -> AuthCookie.NAME.equals(c.getName()));
	}

	@Bean
	public CorsConfigurationSource corsConfigurationSource() {
		CorsConfiguration config = new CorsConfiguration();
		config.setAllowedOrigins(Arrays.stream(allowedOrigins.split(",")).map(String::trim).toList());
		config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
		config.setAllowedHeaders(List.of("Authorization", "Content-Type", "Cache-Control", "X-XSRF-TOKEN", JwtAuthFilter.IDLE_HEADER));
		config.setAllowCredentials(true);

		UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
		source.registerCorsConfiguration("/**", config);
		return source;
	}

	private static void writeJson(HttpServletResponse res, int status, String message) throws java.io.IOException {
		res.setStatus(status);
		res.setContentType(MediaType.APPLICATION_JSON_VALUE);
		res.setCharacterEncoding("UTF-8");
		res.getWriter().write(status == HttpServletResponse.SC_UNAUTHORIZED
            ? ApiResponse.authFailJson(message, "AUTH_REQUIRED") : ApiResponse.failJson(message));
	}
}
