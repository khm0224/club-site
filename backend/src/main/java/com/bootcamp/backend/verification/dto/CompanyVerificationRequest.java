package com.bootcamp.backend.verification.dto;

import java.time.LocalDate;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * 회사 사업자 인증 (POST /api/verifications/company).
 * 사업자번호는 받지 않음 - 가입한 회사의 번호로 검증 (로드맵 3-5 ②). 대표자명은 보냈을 때만 덮어씀
 */
public record CompanyVerificationRequest(
		@NotNull(message = "개업일자를 입력해 주세요.")
		LocalDate openDate,
		@Size(max = 100)
		String representativeName) {
}
