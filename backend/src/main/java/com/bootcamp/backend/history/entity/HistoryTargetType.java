package com.bootcamp.backend.history.entity;

/** shipment_status_histories.target_type */
public enum HistoryTargetType {
	SHIPMENT("요청"),
	ASSIGNMENT("배차");

	private final String label;

	HistoryTargetType(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
