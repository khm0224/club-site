package com.bootcamp.backend.history.entity;

/** shipment_status_histories.changed_by_type */
public enum ChangedByType {
	USER("사람"),
	SYSTEM("시스템");

	private final String label;

	ChangedByType(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
