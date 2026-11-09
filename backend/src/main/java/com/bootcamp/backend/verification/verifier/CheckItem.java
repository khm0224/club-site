package com.bootcamp.backend.verification.verifier;

/** 인증 항목 (API 응답 checks[].item). 회사 인증의 BUSINESS 는 화면에 "사업자" 로 표시 (6-3) */
public enum CheckItem {
	IDENTITY("본인인증"),
	LICENSE("운전면허"),
	FREIGHT_CERT("화물운송 자격"),
	BUSINESS("본인 사업자"),
	CARRIER("소속 운송사"),
	VEHICLE("차량");

	private final String label;

	CheckItem(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
