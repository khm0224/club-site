package com.bootcamp.backend.request.entity;

/** 온도 shipments.cargo_temperature (기본값 없음) */
public enum CargoTemperature {
	AMBIENT("상온"),
	CHILLED("냉장"),
	FROZEN("냉동");

	private final String label;

	CargoTemperature(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
