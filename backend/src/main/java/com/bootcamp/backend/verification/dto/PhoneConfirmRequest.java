package com.bootcamp.backend.verification.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/** 인증번호 확인 요청 (POST /api/verifications/phone/confirm) */
public record PhoneConfirmRequest(
		@NotBlank(message = "휴대폰 번호를 입력해 주세요.")
		@Pattern(regexp = "^01\\d-\\d{3,4}-\\d{4}$", message = "휴대폰 번호는 010-1234-5678 형식으로 입력해 주세요.")
		String phone,
		@NotBlank(message = "인증번호를 입력해 주세요.")
		@Pattern(regexp = "^\\d{6}$", message = "인증번호는 숫자 6자리입니다.")
		String code) {
}
