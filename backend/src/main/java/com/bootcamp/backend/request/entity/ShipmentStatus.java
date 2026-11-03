package com.bootcamp.backend.request.entity;

/** shipments.status (DB.md 4장) */
public enum ShipmentStatus {
	REQUESTED("배차 대기"), // 기사를 기다리는 중 (기사 목록 노출)
	ASSIGNED("배차 완료"), // 기사 수락, 출발 전
	IN_TRANSIT("운송 중"),
	COMPLETED("완료"),
	CANCELED("취소"); // 회사가 요청 취소

	private final String label;

	ShipmentStatus(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
