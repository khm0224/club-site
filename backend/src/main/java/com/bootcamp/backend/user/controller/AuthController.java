package com.bootcamp.backend.user.controller;

import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.AuthCookie;
import com.bootcamp.backend.user.dto.CompanySignupRequest;
import com.bootcamp.backend.user.dto.DriverSignupRequest;
import com.bootcamp.backend.user.dto.LoginRequest;
import com.bootcamp.backend.user.dto.LoginResponse;
import com.bootcamp.backend.user.dto.LoginResult;
import com.bootcamp.backend.user.dto.PasswordResetConfirmRequest;
import com.bootcamp.backend.user.dto.PasswordResetRequest;
import com.bootcamp.backend.user.dto.PersonalSignupRequest;
import com.bootcamp.backend.user.service.AuthService;
import com.bootcamp.backend.user.service.PasswordResetService;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/** 회원가입 · 로그인 (A) - 로그인 없이 호출 가능 */
@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

	private final AuthService authService;
	private final PasswordResetService passwordResetService;
	private final AuthCookie authCookie;

	@PostMapping("/signup/company")
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResponse<Map<String, Long>> signupCompany(@Valid @RequestBody CompanySignupRequest request) {
		return ApiResponse.ok(Map.of("userId", authService.signupCompany(request)), "회원가입이 완료되었습니다.");
	}

	@PostMapping("/signup/personal")
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResponse<Map<String, Long>> signupPersonal(@Valid @RequestBody PersonalSignupRequest request) {
		return ApiResponse.ok(Map.of("userId", authService.signupPersonal(request)), "회원가입이 완료되었습니다.");
	}

	@PostMapping("/signup/driver")
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResponse<Map<String, Long>> signupDriver(@Valid @RequestBody DriverSignupRequest request) {
		return ApiResponse.ok(Map.of("userId", authService.signupDriver(request)), "회원가입이 완료되었습니다.");
	}

	/** 로그인 (C3): 토큰은 본문이 아니라 httpOnly 쿠키(access_token)로. 본문은 회원 정보만 */
	@PostMapping("/login")
	public ApiResponse<LoginResponse> login(@Valid @RequestBody LoginRequest request,
			HttpServletRequest httpRequest, HttpServletResponse httpResponse) {
		LoginResult result = authService.login(request);
		authCookie.write(httpRequest, httpResponse, result.accessToken());
		return ApiResponse.ok(result.response());
	}

	/** 비밀번호 재설정 인증번호 요청 (S3): 일치 여부와 관계없이 같은 응답, 인증번호는 응답에 없음 (서버 로그에만) */
	@PostMapping("/password-reset/request")
	public ApiResponse<Void> requestPasswordReset(@Valid @RequestBody PasswordResetRequest request) {
		passwordResetService.request(request.email(), request.phone());
		return ApiResponse.ok(null, "입력한 정보가 일치하면 인증번호를 보냈습니다.");
	}

	/** 비밀번호 재설정 확인 (S3): 새 비밀번호 저장 + 모든 기기 로그아웃. 토큰은 주지 않음 → 새 비밀번호로 로그인 */
	@PostMapping("/password-reset/confirm")
	public ApiResponse<Void> confirmPasswordReset(@Valid @RequestBody PasswordResetConfirmRequest request) {
		passwordResetService.confirm(request.email(), request.phone(), request.code(), request.newPassword());
		return ApiResponse.ok(null, "비밀번호를 바꿨습니다. 새 비밀번호로 로그인해 주세요.");
	}

	/** 이메일 중복 확인: { "exists": true/false } */
	@GetMapping("/check-email")
	public ApiResponse<Map<String, Boolean>> checkEmail(@RequestParam(name = "email") String email) {
		return ApiResponse.ok(Map.of("exists", authService.existsEmail(email)));
	}
}
