package com.bootcamp.backend.request.entity;

/** 차량 제공 shipments.vehicle_provision_type. NULL = 무관 */
public enum VehicleProvisionType {
	DRIVER_PROVIDED("기사 차량"),
	COMPANY_PROVIDED("회사 차량"),
    OPTIONAL("기사 선택 가능");

	private final String label;

	VehicleProvisionType(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
