package com.bootcamp.backend.assignment.entity;

/** shipment_applications.status. (기사 인증 신청서의 verification.entity.ApplicationStatus 와 다름) */
public enum ShipmentApplicationStatus {
	PENDING("검토 중"),
	SELECTED("선정"),
	REJECTED("거절"),
	WITHDRAWN("철회"),
	CANCELLED("배차 취소됨");

	private final String label;

	ShipmentApplicationStatus(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
