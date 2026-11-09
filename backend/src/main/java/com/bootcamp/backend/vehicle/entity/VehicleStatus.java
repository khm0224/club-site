package com.bootcamp.backend.vehicle.entity;

/** vehicles.status */
public enum VehicleStatus {
	AVAILABLE("운행 가능"),
	MAINTENANCE("정비 중"),
	INACTIVE("운행 중지");

	private final String label;

	VehicleStatus(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
