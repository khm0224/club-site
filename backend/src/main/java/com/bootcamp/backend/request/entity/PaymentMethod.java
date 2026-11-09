package com.bootcamp.backend.request.entity;

/** 결제 방식 shipments.payment_method (기본값 없음, B3) */
public enum PaymentMethod {
	RECEIPT("인수증 (후불)"),
	PREPAID("선불"),
	COD("착불");

	private final String label;

	PaymentMethod(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
