package com.bootcamp.backend.recurring.entity;

/** 정기 배송 규칙 상태 recurring_shipments.status (P5) */
public enum RecurringStatus {
	ACTIVE("운행 중"),
	PAUSED("일시 중지"),
	ENDED("종료");

	private final String label;

	RecurringStatus(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
