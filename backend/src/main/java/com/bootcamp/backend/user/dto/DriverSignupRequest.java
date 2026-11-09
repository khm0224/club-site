package com.bootcamp.backend.user.dto;

import java.time.LocalDate;
import java.time.LocalTime;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** 기사 회원가입 요청 → users + drivers (차량은 가입 후 따로 등록) */
@Getter
@NoArgsConstructor
public class DriverSignupRequest {

	@NotBlank(message = "이메일을 입력해 주세요.")
	@Email(message = "이메일 형식이 올바르지 않습니다.")
	private String email;

	@NotBlank(message = "비밀번호를 입력해 주세요.")
	@Size(min = 8, max = 50, message = "비밀번호는 8자 이상이어야 합니다.")
	private String password;

	@NotBlank(message = "이름을 입력해 주세요.")
	private String name;

	@Pattern(regexp = "^$|^01\\d-\\d{3,4}-\\d{4}$", message = "연락처는 010-1234-5678 형식으로 입력해 주세요.")
	private String phone;

	private String mainLocation;

	@NotBlank(message = "운전면허 번호를 입력해 주세요.")
	private String licenseNumber;

	private LocalDate licenseExpiryDate;

	private LocalTime preferredStartTime;

	private LocalTime preferredEndTime;

	/** 이용약관 동의 (필수, S4) */
	@AssertTrue(message = "이용약관과 개인정보 수집 · 이용에 동의해 주세요.")
	private boolean agreeTerms;

	/** 개인정보 수집 · 이용 동의 (필수, S4) */
	@AssertTrue(message = "이용약관과 개인정보 수집 · 이용에 동의해 주세요.")
	private boolean agreePrivacy;
}
