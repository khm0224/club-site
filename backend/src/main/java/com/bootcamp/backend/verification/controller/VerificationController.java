package com.bootcamp.backend.verification.controller;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.verification.dto.PhoneCodeRequest;
import com.bootcamp.backend.verification.dto.PhoneCodeResponse;
import com.bootcamp.backend.verification.dto.PhoneConfirmRequest;
import com.bootcamp.backend.verification.dto.PhoneConfirmResponse;
import com.bootcamp.backend.verification.service.PhoneVerificationService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/** 회원 인증 (로드맵 6장). 본인인증은 로그인한 누구나 */
@RestController
@RequestMapping("/api/verifications")
@RequiredArgsConstructor
public class VerificationController {

	private final PhoneVerificationService phoneVerificationService;

	@PostMapping("/phone/request")
	public ApiResponse<PhoneCodeResponse> requestPhoneCode(@AuthenticationPrincipal LoginUser loginUser,
			@Valid @RequestBody PhoneCodeRequest request) {
		return ApiResponse.ok(phoneVerificationService.requestCode(loginUser.userId(), request.phone()),
				"인증번호를 보냈습니다. (시연용: 화면에 표시)");
	}

	@PostMapping("/phone/confirm")
	public ApiResponse<PhoneConfirmResponse> confirmPhone(@AuthenticationPrincipal LoginUser loginUser,
			@Valid @RequestBody PhoneConfirmRequest request) {
		return ApiResponse.ok(phoneVerificationService.confirm(loginUser.userId(), request.phone(), request.code()),
				"본인인증이 완료되었습니다.");
	}
}
