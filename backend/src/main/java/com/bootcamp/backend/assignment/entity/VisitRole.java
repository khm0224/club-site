package com.bootcamp.backend.assignment.entity;

/** 배차별 지점 진행의 지점 종류 shipment_stop_executions.visit_role (P4) */
public enum VisitRole {
	PICKUP("최초 상차지"),
	STOP("경유지"),
	DELIVERY("최종 하차지"),
	RETURN("복귀지 (출발지)");

	private final String label;

	VisitRole(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
