package com.bootcamp.backend.request.entity;

/** shipments.request_type. COMPANY 면 sender_company_id 필수 */
public enum RequestType {
	PERSONAL("개인 요청"),
	COMPANY("회사 요청");

	private final String label;

	RequestType(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
