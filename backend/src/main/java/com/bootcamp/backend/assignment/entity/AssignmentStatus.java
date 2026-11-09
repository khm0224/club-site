package com.bootcamp.backend.assignment.entity;

/** shipment_assignments.status (2차_내용 0-3) */
public enum AssignmentStatus {
	PENDING("수락 대기"),
	ACCEPTED("배차 확정"),
	DEPARTED("출발"),
	PICKED_UP("상차 완료"),
	DELIVERED("하차 완료"),
	COMPLETED("완료"),
	REJECTED("거절"),
	CANCELLED("취소");

	private final String label;

	AssignmentStatus(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
