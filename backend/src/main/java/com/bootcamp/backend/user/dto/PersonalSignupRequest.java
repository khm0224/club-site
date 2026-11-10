package com.bootcamp.backend.user.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** 개인 화주 회원가입 → users (화주 역할) */
public record PersonalSignupRequest(
		@NotBlank(message = "이메일을 입력해 주세요.")
		@Email(message = "이메일 형식이 올바르지 않습니다.")
		@Size(max = 255) String email,
		@NotBlank(message = "비밀번호를 입력해 주세요.")
		@Size(min = 8, max = 50, message = "비밀번호는 8~50자로 입력해 주세요.") String password,
		@NotBlank(message = "이름을 입력해 주세요.")
		@Size(max = 100) String name,
		@Pattern(regexp = "^$|^01\\d-\\d{3,4}-\\d{4}$",
				message = "연락처는 010-1234-5678 형식으로 입력해 주세요.") String phone,
		/**
		 * 이용약관 동의 (필수, S4). record 는 칸이 빠지면 primitive boolean 을 못 만들어 "요청 형식" 오류가 나므로 Boolean.
		 * @AssertTrue 는 null 을 통과시키므로 @NotNull 을 같이 붙임 (회사 · 기사 가입 DTO 는 빠지면 false 라 그대로)
		 */
		@NotNull(message = NEED_AGREE) @AssertTrue(message = NEED_AGREE) Boolean agreeTerms,
		/** 개인정보 수집 · 이용 동의 (필수, S4) */
		@NotNull(message = NEED_AGREE) @AssertTrue(message = NEED_AGREE) Boolean agreePrivacy) {

	static final String NEED_AGREE = "이용약관과 개인정보 수집 · 이용에 동의해 주세요.";
}
