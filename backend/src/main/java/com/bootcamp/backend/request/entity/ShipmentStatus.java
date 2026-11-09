package com.bootcamp.backend.request.entity;

/** shipments.status (2차_내용 0-3). 기사에게 공개되는 상태는 REQUESTED 하나 */
public enum ShipmentStatus {
	REQUESTED("배차 대기"),
	ASSIGNED("배차 완료"),
	PICKED_UP("운송 중"),
	DELIVERED("하차 완료"),
	COMPLETED("완료"),
	CANCELLED("취소");

	private final String label;

	ShipmentStatus(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
