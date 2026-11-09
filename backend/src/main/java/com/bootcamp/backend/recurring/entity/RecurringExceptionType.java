package com.bootcamp.backend.recurring.entity;

/** 정기 배송 날짜 예외 recurring_shipment_exceptions.exception_type (P5) */
public enum RecurringExceptionType {
	SKIP("쉬는 날"),
	EXTRA("추가 운행"),
	OVERRIDE("시각 · 대수 변경");

	private final String label;

	RecurringExceptionType(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
