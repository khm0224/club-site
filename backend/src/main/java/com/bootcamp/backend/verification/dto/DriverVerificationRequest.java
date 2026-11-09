package com.bootcamp.backend.verification.dto;

import java.time.LocalDate;

import com.bootcamp.backend.user.entity.AffiliationType;
import com.bootcamp.backend.verification.entity.RequestedType;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/**
 * 기사 인증 신청 (POST /api/verifications/driver, 로드맵 6-2).
 * requestedType · affiliationType 은 화면이 GET /api/verifications/me 의 workTypes 에서 그대로 복사해서 보냄.
 * 방식별 필수값(사업자번호 · 운송사 번호)은 서비스에서 검사 (WorkType)
 */
public record DriverVerificationRequest(
		@NotNull(message = "일하는 방식을 선택해 주세요.")
		RequestedType requestedType,
		AffiliationType affiliationType,
		@NotBlank(message = "운전면허 번호를 입력해 주세요.")
		String licenseNumber,
		@NotNull(message = "운전면허 유효기간을 입력해 주세요.")
		LocalDate licenseExpiryDate,
		@NotBlank(message = "화물운송 자격번호를 입력해 주세요.")
		String freightCertificateNumber,
		/** 본인 사업자번호 (지입 · 개인 · 혼합) */
		String businessNumber,
		/** 소속 운송사 사업자번호 (직영 · 지입 · 혼합) */
		String carrierBusinessNumber) {
}
