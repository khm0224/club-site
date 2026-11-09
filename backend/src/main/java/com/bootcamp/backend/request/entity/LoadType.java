package com.bootcamp.backend.request.entity;

/** 적재 shipments.load_type */
public enum LoadType {
	EXCLUSIVE("독차"),
	SHARED_ALLOWED("혼적 허용");

	private final String label;

	LoadType(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
