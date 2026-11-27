package com.bootcamp.backend.request.dto;

import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.VehicleProvisionType;
import com.fasterxml.jackson.annotation.JsonUnwrapped;

/** 목록 한 줄 (화주 내 요청 목록 · 기사 공개 목록 공통). 요청 칸은 펼쳐서 내보냄 (평평한 JSON) */
public record ShipmentListItem(
		@JsonUnwrapped ShipmentSummary shipment,
		String driverName,
		Long stopCount,
		/** 배차는 됐지만 기사님이 아직 수락 전 (목록 배지를 "수락 대기"로). 화주 목록에서만 채움, 나머지는 null */
		Boolean assignmentPending,
		/** 회사 차량 제공 여부 (요청에 저장된 값 그대로) */
		VehicleProvisionType vehicleProvisionType) {

	public static ShipmentListItem of(Shipment s, String driverName) {
		// 아직 집계를 연결하지 않은 기존 호출은 '경유지 없음(0)' 대신 미조회(null)로 구분합니다.
		return of(s, driverName, null);
	}

	/** 화주 목록에 실제 저장된 경유지 수를 추가합니다. 경유지 없는 요청은 0입니다. */
	public static ShipmentListItem of(Shipment s, String driverName, Long stopCount) {
		return new ShipmentListItem(ShipmentSummary.from(s), driverName, stopCount, null, s.getVehicleProvisionType());
	}

	/** 기사 공개 목록용: 운송비 = 기사가 받는 돈 (ShipmentSummary.forDriver) */
	public ShipmentListItem forDriver() {
		return new ShipmentListItem(shipment.forDriver(), driverName, stopCount, assignmentPending, vehicleProvisionType);
	}

	/** 화주 목록: 경유지 수 + 수락 대기 여부까지 */
	public static ShipmentListItem of(Shipment s, String driverName, Long stopCount, boolean assignmentPending) {
		return new ShipmentListItem(ShipmentSummary.from(s), driverName, stopCount, assignmentPending, s.getVehicleProvisionType());
	}
}
