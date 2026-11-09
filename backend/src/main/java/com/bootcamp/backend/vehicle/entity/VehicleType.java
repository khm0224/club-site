package com.bootcamp.backend.vehicle.entity;

/** 차종 (vehicles.vehicle_type, shipments.required_vehicle_type). 요청은 NULL = 무관. 수정_단순 0-1 */
public enum VehicleType {
	CARGO("카고"),
	BOX("탑차"),
	WING_BODY("윙바디"),
	REFRIGERATED("냉장탑차"),
	FREEZER("냉동탑차");

	private final String label;

	VehicleType(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
