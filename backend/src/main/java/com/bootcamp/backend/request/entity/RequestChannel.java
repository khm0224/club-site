package com.bootcamp.backend.request.entity;

/** shipments.request_channel */
public enum RequestChannel {
	WEB("웹"),
	PHONE("전화"),
	OTHER("기타");

	private final String label;

	RequestChannel(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
