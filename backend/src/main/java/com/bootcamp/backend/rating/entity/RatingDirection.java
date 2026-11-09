package com.bootcamp.backend.rating.entity;

/** 평가 방향 ratings.direction (P6) */
public enum RatingDirection {
	SHIPPER_TO_DRIVER("화주 → 기사"),
	DRIVER_TO_SHIPPER("기사 → 화주");

	private final String label;

	RatingDirection(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
