package com.bootcamp.backend.verification.entity;

/** 기사 인증 신청 유형 - 본인 사업체 × 회사 소속 조합 */
public enum RequestedType {
	INDIVIDUAL, // 본인 사업체만 (개인)
	COMPANY, // 회사 소속만 (직영)
	HYBRID // 둘 다 (지입 · 혼합)
}
