package com.bootcamp.backend.settlement.entity;

/** settlements.status (B2). 엔티티 Settlement, 로직은 P6 */
public enum SettlementStatus {
	PENDING("정산 대기"),
	CONFIRMED("금액 확정"),
	PAID("지급 완료"),
	ON_HOLD("보류"),
	CANCELLED("취소");

	private final String label;

	SettlementStatus(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
