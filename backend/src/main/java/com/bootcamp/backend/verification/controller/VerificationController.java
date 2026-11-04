package com.bootcamp.backend.verification.controller;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.verification.dto.CompanyVerificationRequest;
import com.bootcamp.backend.verification.dto.DriverVerificationRequest;
import com.bootcamp.backend.verification.dto.MyVerificationResponse;
import com.bootcamp.backend.verification.dto.PhoneCodeRequest;
import com.bootcamp.backend.verification.dto.PhoneCodeResponse;
import com.bootcamp.backend.verification.dto.PhoneConfirmRequest;
import com.bootcamp.backend.verification.dto.PhoneConfirmResponse;
import com.bootcamp.backend.verification.dto.VerificationResultResponse;
import com.bootcamp.backend.verification.service.CompanyVerificationService;
import com.bootcamp.backend.verification.service.DriverVerificationService;
import com.bootcamp.backend.verification.service.MyVerificationService;
import com.bootcamp.backend.verification.service.PhoneVerificationService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/** 회원 인증 (로드맵 6장). 본인인증은 로그인한 누구나 */
@RestController
@RequestMapping("/api/verifications")
@RequiredArgsConstructor
public class VerificationController {

	private final PhoneVerificationService phoneVerificationService;
	private final CompanyVerificationService companyVerificationService;
	private final DriverVerificationService driverVerificationService;
	private final MyVerificationService myVerificationService;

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

	/** 내 인증 상태 + 기사면 일하는 방식 선택지 · 입력칸 미리 채우기 (로그인한 누구나) */
	@GetMapping("/me")
	public ApiResponse<MyVerificationResponse> me(@AuthenticationPrincipal LoginUser loginUser) {
		return ApiResponse.ok(myVerificationService.getMine(loginUser.userId()));
	}

	/** 기사 인증 신청 (DRIVER 전용, SecurityConfig). 거절이어도 200 → data.status 로 분기 */
	@PostMapping("/driver")
	public ApiResponse<VerificationResultResponse> applyDriver(@AuthenticationPrincipal LoginUser loginUser,
			@Valid @RequestBody DriverVerificationRequest request) {
		return ApiResponse.ok(driverVerificationService.apply(loginUser.userId(), request));
	}

	/** 회사 화주 사업자 인증 (COMPANY 전용, SecurityConfig). 거절이어도 200 → data.status 로 분기 */
	@PostMapping("/company")
	public ApiResponse<VerificationResultResponse> verifyCompany(@AuthenticationPrincipal LoginUser loginUser,
			@Valid @RequestBody CompanyVerificationRequest request) {
		return ApiResponse.ok(companyVerificationService.verify(loginUser.userId(), request));
	}
}
