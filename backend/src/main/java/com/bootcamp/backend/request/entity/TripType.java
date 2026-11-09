package com.bootcamp.backend.request.entity;

/** 편도 · 왕복 shipments.trip_type */
public enum TripType {
	ONE_WAY("편도"),
	ROUND_TRIP("왕복");

	private final String label;

	TripType(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
