package com.bootcamp.backend.report.entity;

/** reports.status (3차 01 C1). 접수 → 검토 중 → 처리함 · 기각 */
public enum ReportStatus {
	RECEIVED("접수"),
	IN_REVIEW("검토 중"),
	ACTION_TAKEN("처리함"),
	DISMISSED("기각");

	private final String label;

	ReportStatus(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
