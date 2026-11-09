package com.bootcamp.backend.request.entity;

/** 품목 shipments.cargo_type. OTHER 면 cargo_description 필수 */
public enum CargoType {
	GENERAL_GOODS("일반 공산품 · 부품"),
	FOOD_AGRI("식품 · 농산물"),
	CONSTRUCTION("건축자재 · 철강"),
	FURNITURE_APPLIANCE("가구 · 가전"),
	PACKAGED_MACHINERY("포장된 기계 · 부품"),
	HOUSEHOLD("생활용품 · 잡화"),
	OTHER("기타");

	private final String label;

	CargoType(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
