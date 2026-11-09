package com.bootcamp.backend.request.entity;

/** 경유지 종류 shipment_stops.stop_type */
public enum StopType {
	PICKUP("상차"),
	DROPOFF("하차"),
	BOTH("하차 + 상차");

	private final String label;

	StopType(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
