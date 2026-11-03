package com.bootcamp.backend.vehicle.entity;

/** 차종 (vehicles.vehicle_type, shipments.required_vehicle_type) */
public enum VehicleType {
	CARGO("카고"),
	WING("윙바디"),
	REFRIGERATED("냉동탑차");

	private final String label;

	VehicleType(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
