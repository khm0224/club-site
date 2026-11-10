package com.bootcamp.backend.config;

import java.util.Arrays;
import java.util.List;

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
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.JwtAuthFilter;
import com.bootcamp.backend.common.security.JwtProvider;
import com.bootcamp.backend.user.repository.UserRepository;

import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;

/**
 * 인증·권한 설정 (A 담당)
 * 허용 경로를 추가할 때는 A에게 요청하거나 PR에 적어 주세요.
 */
@Configuration
@RequiredArgsConstructor
public class SecurityConfig {

	private final JwtProvider jwtProvider;
	private final UserRepository userRepository;

	@Value("${app.cors.allowed-origins}")
	private String allowedOrigins;

	@Bean
	public PasswordEncoder passwordEncoder() {
		return new BCryptPasswordEncoder();
	}

	@Bean
	public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
		http.cors(cors -> cors.configurationSource(corsConfigurationSource()));
		http.csrf(csrf -> csrf.disable());
		http.formLogin(form -> form.disable());
		http.httpBasic(basic -> basic.disable());
		http.sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS));

		http.authorizeHttpRequests(auth -> auth
				.requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
				// 회원 · 인증 (A)
				.requestMatchers("/api/auth/**").permitAll()
				// 약관 · 개인정보 원문 (S4): 가입 전에 읽어야 하므로 비로그인도
				.requestMatchers(HttpMethod.GET, "/api/policies/**").permitAll()
				// 회원 인증: 본인인증(/phone/**)은 로그인한 누구나 (anyRequest), 기사 · 회사 인증은 유형별
				.requestMatchers("/api/verifications/driver").hasRole("DRIVER")
				.requestMatchers("/api/verifications/company").hasRole("COMPANY")
				// 요금 미리 계산은 비로그인도 가능 (B)
				.requestMatchers(HttpMethod.POST, "/api/requests/estimate").permitAll()
				// 배차 · 기사 (C)
				.requestMatchers("/api/requests/open/**", "/api/requests/*/accept").hasRole("DRIVER")
				.requestMatchers("/api/vehicles/**", "/api/drivers/**").hasRole("DRIVER")
				// 운송 진행 · 내역 (D)
				.requestMatchers("/api/assignments/**").hasRole("DRIVER")
				// 운송 요청 · 회사 (B)
				.requestMatchers("/api/requests/**").hasRole("COMPANY")
				.anyRequest().authenticated());

		http.exceptionHandling(ex -> ex
				.authenticationEntryPoint((req, res, e) -> writeJson(res, HttpServletResponse.SC_UNAUTHORIZED, "로그인이 필요합니다."))
				.accessDeniedHandler((req, res, e) -> writeJson(res, HttpServletResponse.SC_FORBIDDEN, "권한이 없습니다.")));

		http.addFilterBefore(new JwtAuthFilter(jwtProvider, userRepository), UsernamePasswordAuthenticationFilter.class);
		return http.build();
	}

	@Bean
	public CorsConfigurationSource corsConfigurationSource() {
		CorsConfiguration config = new CorsConfiguration();
		config.setAllowedOrigins(Arrays.stream(allowedOrigins.split(",")).map(String::trim).toList());
		config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
		config.setAllowedHeaders(List.of("Authorization", "Content-Type", "Cache-Control"));
		config.setAllowCredentials(true);

		UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
		source.registerCorsConfiguration("/**", config);
		return source;
	}

	private static void writeJson(HttpServletResponse res, int status, String message) throws java.io.IOException {
		res.setStatus(status);
		res.setContentType(MediaType.APPLICATION_JSON_VALUE);
		res.setCharacterEncoding("UTF-8");
		res.getWriter().write(ApiResponse.failJson(message));
	}
}
