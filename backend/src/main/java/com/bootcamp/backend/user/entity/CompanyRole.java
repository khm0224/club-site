package com.bootcamp.backend.user.entity;

/** 회사 내 역할 company_member_roles.role (소속 1건에 여러 개) */
public enum CompanyRole {
	ADMIN("관리자"),
	DISPATCHER("배차 담당"),
	REQUESTER("요청 담당"),
	DRIVER("기사");

	private final String label;

	CompanyRole(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
