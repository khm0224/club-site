package com.bootcamp.backend.user.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * 내 정보 수정 (PATCH /api/users/me)
 * 이메일(로그인 아이디) · 연락처만 수정합니다. 이름 · 회사 정보는 고객센터 문의.
 */
@Getter
@NoArgsConstructor
public class MyInfoUpdateRequest {

	@NotBlank(message = "이메일을 입력해 주세요.")
	@Email(message = "이메일 형식이 올바르지 않습니다.")
	@Size(max = 255, message = "이메일은 255자 이하로 입력해 주세요.")
	private String email;

	@NotBlank(message = "연락처를 입력해 주세요.")
	@Pattern(regexp = "^01\\d-\\d{3,4}-\\d{4}$", message = "연락처는 010-1234-5678 형식으로 입력해 주세요.")
	private String phone;
}
