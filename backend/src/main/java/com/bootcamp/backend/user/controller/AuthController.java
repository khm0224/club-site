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
import com.bootcamp.backend.user.dto.CompanySignupRequest;
import com.bootcamp.backend.user.dto.DriverSignupRequest;
import com.bootcamp.backend.user.dto.LoginRequest;
import com.bootcamp.backend.user.dto.LoginResponse;
import com.bootcamp.backend.user.dto.PersonalSignupRequest;
import com.bootcamp.backend.user.service.AuthService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/** 회원가입 · 로그인 (A) - 로그인 없이 호출 가능 */
@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

	private final AuthService authService;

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

	@PostMapping("/login")
	public ApiResponse<LoginResponse> login(@Valid @RequestBody LoginRequest request) {
		return ApiResponse.ok(authService.login(request));
	}

	/** 이메일 중복 확인: { "exists": true/false } */
	@GetMapping("/check-email")
	public ApiResponse<Map<String, Boolean>> checkEmail(@RequestParam(name = "email") String email) {
		return ApiResponse.ok(Map.of("exists", authService.existsEmail(email)));
	}
}
