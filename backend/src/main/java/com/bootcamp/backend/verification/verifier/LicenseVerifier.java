package com.bootcamp.backend.verification.verifier;

import java.time.LocalDate;

/** 운전면허 진위 (실제: 경찰청 · 도로교통공단 - 허가 사업자만 사용 가능) */
public interface LicenseVerifier {

	/**
	 * 존재 · 정상 · 만료 전 · 이름 일치 · 입력한 유효기간 일치.
	 * 유효기간이 등록 정보와 같아야 통과하므로, 승인 시 drivers 에는 입력값(= 등록 정보)을 저장하면 됩니다.
	 */
	CheckResult verify(String licenseNumber, LocalDate expiryInput, String realName, LocalDate today);
}
