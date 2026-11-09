package com.bootcamp.backend.user.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** 회사 회원가입 요청 → users + companies + company_members(OWNER) */
@Getter
@NoArgsConstructor
public class CompanySignupRequest {

	// 계정 (users)
	@NotBlank(message = "이메일을 입력해 주세요.")
	@Email(message = "이메일 형식이 올바르지 않습니다.")
	private String email;

	@NotBlank(message = "비밀번호를 입력해 주세요.")
	@Size(min = 8, max = 50, message = "비밀번호는 8자 이상이어야 합니다.")
	private String password;

	@NotBlank(message = "담당자 이름을 입력해 주세요.")
	private String name;

	@Pattern(regexp = "^$|^01\\d-\\d{3,4}-\\d{4}$", message = "연락처는 010-1234-5678 형식으로 입력해 주세요.")
	private String phone;

	// 회사 (companies)
	@NotBlank(message = "회사명을 입력해 주세요.")
	private String companyName;

	@NotBlank(message = "사업자등록번호를 입력해 주세요.")
	/** 하이픈 있어도 · 없어도 됨. 저장은 숫자 10자리 (BusinessNumbers.normalize) */
	@Pattern(regexp = "^(\\d{3}-\\d{2}-\\d{5}|\\d{10})$", message = "사업자등록번호는 000-00-00000 형식으로 입력해 주세요.")
	private String businessNumber;

	private String representativeName;

	private String companyPhone;

	private String address;

	/** 이용약관 동의 (필수, S4) */
	@AssertTrue(message = "이용약관과 개인정보 수집 · 이용에 동의해 주세요.")
	private boolean agreeTerms;

	/** 개인정보 수집 · 이용 동의 (필수, S4) */
	@AssertTrue(message = "이용약관과 개인정보 수집 · 이용에 동의해 주세요.")
	private boolean agreePrivacy;
}
