package com.bootcamp.backend.assignment.entity;

/** 화물 작업 종류 shipment_cargo_operations.operation_type (P4) */
public enum CargoOperationType {
	LOAD("상차"),
	UNLOAD("하차");

	private final String label;

	CargoOperationType(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
