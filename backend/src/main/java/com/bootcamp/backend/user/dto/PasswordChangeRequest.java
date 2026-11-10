package com.bootcamp.backend.user.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** 비밀번호 변경 (로그인 상태, S3). 새 비밀번호 규칙은 가입과 같음 */
public record PasswordChangeRequest(
		@NotBlank(message = "현재 비밀번호를 입력해 주세요.") String currentPassword,
		@NotBlank(message = "새 비밀번호를 입력해 주세요.")
		@Size(min = 8, max = 50, message = "비밀번호는 8~50자로 입력해 주세요.") String newPassword) {
}
