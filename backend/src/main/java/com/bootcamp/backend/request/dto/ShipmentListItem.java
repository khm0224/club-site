package com.bootcamp.backend.request.dto;

import com.bootcamp.backend.request.entity.Shipment;
import com.fasterxml.jackson.annotation.JsonUnwrapped;

/** 목록 한 줄 (화주 내 요청 목록 · 기사 공개 목록 공통). 요청 칸은 펼쳐서 내보냄 (평평한 JSON) */
public record ShipmentListItem(
		@JsonUnwrapped ShipmentSummary shipment,
		String driverName) {

	public static ShipmentListItem of(Shipment s, String driverName) {
		return new ShipmentListItem(ShipmentSummary.from(s), driverName);
	}
}
