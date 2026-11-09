package com.bootcamp.backend.user.entity;

/** companies.status */
public enum CompanyStatus {
	ACTIVE("운영"),
	SUSPENDED("정지"),
	CLOSED("폐업");

	private final String label;

	CompanyStatus(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
