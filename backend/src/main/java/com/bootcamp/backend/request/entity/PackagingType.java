package com.bootcamp.backend.request.entity;

/** 포장 형태 shipments.cargo_packaging_type, shipment_cargo_items.quantity_unit */
public enum PackagingType {
	PALLET("팔레트"),
	BOX("박스"),
	UNPACKED("포장 없음"),
	OTHER("기타");

	private final String label;

	PackagingType(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
