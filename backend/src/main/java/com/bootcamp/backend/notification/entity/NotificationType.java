package com.bootcamp.backend.notification.entity;

/** notifications.type (B4, 10개) */
public enum NotificationType {
	APPLICATION_RECEIVED("지원 도착"),
	APPLICATION_SELECTED("선정됨"),
	APPLICATION_REJECTED("거절됨"),
	ASSIGNMENT_CANCELLED("배차 취소"),
	SHIPMENT_STATUS_CHANGED("운송 상태 변경"),
	RECURRING_OFFER("정기 운송 우선 제안"),
	VERIFICATION_RESULT("인증 결과"),
	LICENSE_EXPIRING("면허 만료 임박"),
	SETTLEMENT_PAID("정산 지급"),
	NOTICE("공지");

	private final String label;

	NotificationType(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
