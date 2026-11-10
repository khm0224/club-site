package com.bootcamp.backend.user.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** 비밀번호 재설정 확인: 인증번호 + 새 비밀번호 (S3). 새 비밀번호 규칙은 가입과 같음 */
public record PasswordResetConfirmRequest(
		@NotBlank(message = "이메일을 입력해 주세요.")
		@Email(message = "이메일 형식이 올바르지 않습니다.")
		@Size(max = 255) String email,
		@NotBlank(message = "휴대폰 번호를 입력해 주세요.")
		@Size(max = 20) String phone,
		@NotBlank(message = "인증번호를 입력해 주세요.") String code,
		@NotBlank(message = "새 비밀번호를 입력해 주세요.")
		@Size(min = 8, max = 50, message = "비밀번호는 8~50자로 입력해 주세요.") String newPassword) {
}
