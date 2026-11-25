package com.bootcamp.backend.user.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * 내 정보 수정 (PATCH /api/users/me, 4-3)
 * 이름 · 이메일(로그인 아이디) · 연락처. 회사 정보는 고객센터 문의.
 */
@Getter
@NoArgsConstructor
public class MyInfoUpdateRequest {

	/** 빼면 그대로 둠 (이메일 · 연락처만 보내던 요청도 그대로 동작). 보내면 빈 값은 안 됨 */
	@Pattern(regexp = ".*\\S.*", message = "이름을 입력해 주세요.")
	@Size(max = 100, message = "이름은 100자 이하로 입력해 주세요.")
	private String name;

	@NotBlank(message = "이메일을 입력해 주세요.")
	@Email(message = "이메일 형식이 올바르지 않습니다.")
	@Size(max = 255, message = "이메일은 255자 이하로 입력해 주세요.")
	private String email;

	@NotBlank(message = "연락처를 입력해 주세요.")
	@Pattern(regexp = "^01\\d-\\d{3,4}-\\d{4}$", message = "연락처는 010-1234-5678 형식으로 입력해 주세요.")
	private String phone;

	/** 이메일 · 이름 · 연락처 중 하나라도 바꿀 때 필요한 현재 비밀번호 (보안 14-9, REPORT 9). 바뀐 게 없으면 보내지 않아도 됨 */
	private String currentPassword;
}
