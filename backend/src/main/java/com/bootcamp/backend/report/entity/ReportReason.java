package com.bootcamp.backend.report.entity;

/** reports.reason_code (3차 01 C1 ②). 화면 문구는 label 을 그대로 씀 */
public enum ReportReason {
	NO_SHOW("약속한 곳에 오지 않음 · 연락 안 됨"),
	LATE("많이 늦음"),
	CARGO_DAMAGE("화물이 부서짐 · 없어짐"),
	WRONG_INFO("요청 내용과 실제가 다름 (화물 · 무게 · 작업)"),
	PAYMENT("운임 · 정산 문제"),
	ABUSE("욕설 · 부적절한 행동"),
	OTHER("기타");

	private final String label;

	ReportReason(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
