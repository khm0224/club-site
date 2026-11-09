package com.bootcamp.backend.recurring.entity;

/** 우선 기사 제안 상태 recurring_shipment_offers.status (P5) */
public enum RecurringOfferStatus {
	PENDING("응답 대기"),
	ACCEPTED("수락"),
	REJECTED("거절"),
	EXPIRED("기한 지남"),
	CANCELLED("취소");

	private final String label;

	RecurringOfferStatus(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
