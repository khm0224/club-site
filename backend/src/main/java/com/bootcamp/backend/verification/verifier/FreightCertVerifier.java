package com.bootcamp.backend.verification.verifier;

/** 화물운송 종사자격 (실제: 교통안전공단 - 공개 API 없음) */
public interface FreightCertVerifier {

	/** 존재 · 정상 · 이름 일치 */
	CheckResult verify(String certNumber, String realName);
}
