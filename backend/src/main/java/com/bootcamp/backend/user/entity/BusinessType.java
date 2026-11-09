package com.bootcamp.backend.user.entity;

/** companies.business_type */
public enum BusinessType {
	SOLE_PROPRIETOR("개인사업자"),
	CORPORATION("법인");

	private final String label;

	BusinessType(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
