package com.bootcamp.backend.report.entity;

/** user_sanctions.sanction_type (3차 01 C1 ⑤). 단계는 관리자가 고름 — 자동으로 올라가지 않음 */
public enum SanctionType {
	WARNING("경고"),
	SUSPENSION("일시 정지"),
	BAN("영구 정지");

	private final String label;

	SanctionType(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
