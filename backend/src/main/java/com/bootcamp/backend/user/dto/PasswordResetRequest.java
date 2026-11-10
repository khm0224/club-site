package com.bootcamp.backend.user.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** 비밀번호 재설정 인증번호 요청 (로그인 안 함, S3) */
public record PasswordResetRequest(
		@NotBlank(message = "이메일을 입력해 주세요.")
		@Email(message = "이메일 형식이 올바르지 않습니다.")
		@Size(max = 255) String email,
		@NotBlank(message = "휴대폰 번호를 입력해 주세요.")
		@Size(max = 20) String phone) {
}
