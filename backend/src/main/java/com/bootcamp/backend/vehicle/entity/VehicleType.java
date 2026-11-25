package com.bootcamp.backend.vehicle.entity;

import com.bootcamp.backend.request.entity.CargoTemperature;

/** 차종 (vehicles.vehicle_type, shipments.required_vehicle_type). 요청은 NULL = 무관. 수정_단순 0-1 */
public enum VehicleType {
	CARGO("카고"),
	BOX("탑차"),
	WING_BODY("윙바디"),
	REFRIGERATED("냉장탑차"),
	FREEZER("냉동탑차"),
	REFRIGERATED_WING_BODY("냉장 윙바디"),
	FREEZER_WING_BODY("냉동 윙바디");

	private final String label;

	VehicleType(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}

	public boolean isTemperatureControlled() {
		return this == REFRIGERATED || this == FREEZER
				|| this == REFRIGERATED_WING_BODY || this == FREEZER_WING_BODY;
	}

	/** 냉장·냉동은 서로 대체하지 않는다. 상온 및 온도 없는 기존 조회는 종전 허용 범위를 유지한다. */
	public boolean supportsTemperature(CargoTemperature temperature) {
		if (temperature == null || temperature == CargoTemperature.AMBIENT) return true;
		return switch (temperature) {
			case CHILLED -> this == REFRIGERATED || this == REFRIGERATED_WING_BODY;
			case FROZEN -> this == FREEZER || this == FREEZER_WING_BODY;
			default -> true;
		};
	}
}
