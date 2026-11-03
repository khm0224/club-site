package com.bootcamp.backend.assignment.entity;

/** dispatches.status - 단계는 앞으로만 이동합니다. (DB.md 4장) */
public enum DispatchStatus {
	ASSIGNED("배차 완료"), // 수락함
	DEPARTED("출발"), // 상차지로 출발
	PICKED_UP("상차 완료"), // 하차지로 이동 중
	COMPLETED("하차 완료"),
	CANCELED("취소"); // 출발 전 기사가 취소

	private final String label;

	DispatchStatus(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
