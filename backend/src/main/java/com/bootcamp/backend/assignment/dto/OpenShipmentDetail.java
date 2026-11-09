package com.bootcamp.backend.assignment.dto;

import com.bootcamp.backend.request.dto.ShipmentSummary;
import com.bootcamp.backend.request.entity.Shipment;
import com.fasterxml.jackson.annotation.JsonUnwrapped;

/**
 * 기사용 공개 요청 상세. 상 · 하차지 담당자 연락처는 배차 후(내 운송)에만 보여줍니다.
 * eligibility 는 "지금 내가 수락할 수 있는지" 화면에 미리 보여주기 위한 값입니다.
 * licenseValid(M2) · scheduleConflict(M4) 는 P3 가 추가합니다.
 */
public record OpenShipmentDetail(
		@JsonUnwrapped ShipmentSummary shipment,
		Eligibility eligibility) {

	/**
	 * verified = 기사 인증 승인, hasSuitableVehicle = 조건에 맞는 승인된 차 있음.
	 * canAccept = 공개 상태 + verified + drivable + hasSuitableVehicle
	 */
	public record Eligibility(boolean verified, boolean drivable, boolean hasSuitableVehicle,
			String suitablePlateNumber, boolean canAccept) {
	}

	public static OpenShipmentDetail of(Shipment s, Eligibility eligibility) {
		return new OpenShipmentDetail(ShipmentSummary.from(s), eligibility);
	}
}
