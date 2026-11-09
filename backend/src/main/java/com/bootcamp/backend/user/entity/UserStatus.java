package com.bootcamp.backend.user.entity;

/** users.status. WITHDRAWN 이면 withdrawn_at 필수 + 개인정보 익명화 (S6) */
public enum UserStatus {
	ACTIVE("정상"),
	SUSPENDED("정지"),
	WITHDRAWN("탈퇴");

	private final String label;

	UserStatus(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
