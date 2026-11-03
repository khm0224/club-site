package com.bootcamp.backend.request.service;

import java.math.BigDecimal;
import java.math.RoundingMode;

import com.bootcamp.backend.vehicle.entity.VehicleType;

/**
 * 예상 요금 계산 - 요금 공식은 이 클래스 한 곳에서만 관리합니다. (DB.md 6장)
 * 금액은 팀에서 정한 값으로 바꿔 쓰면 됩니다.
 */
public final class FeeCalculator {

	public static final int BASE_FEE = 50_000; // 기본 요금
	public static final int PER_KM = 1_500; // km 당
	public static final int PER_TON = 20_000; // 필요 톤수 1톤 당
	public static final int WING_EXTRA = 10_000; // 윙바디
	public static final int REFRIGERATED_EXTRA = 30_000; // 냉동탑차
	public static final int COLD_CARGO_EXTRA = 20_000; // 화물 종류: 냉장/냉동
	public static final int FRAGILE_CARGO_EXTRA = 15_000; // 화물 종류: 파손주의

	private FeeCalculator() {
	}

	/** 항목별 금액 */
	public record Breakdown(int baseFee, int distanceFee, int tonnageFee, int vehicleFee, int cargoFee, int total) {
	}

	public static int calculate(BigDecimal distanceKm, BigDecimal requiredTonnage, VehicleType vehicleType, String cargoType) {
		return breakdown(distanceKm, requiredTonnage, vehicleType, cargoType).total();
	}

	public static Breakdown breakdown(BigDecimal distanceKm, BigDecimal requiredTonnage, VehicleType vehicleType, String cargoType) {
		int distanceFee = multiply(distanceKm, PER_KM);
		int tonnageFee = multiply(requiredTonnage, PER_TON);

		int vehicleFee = 0;
		if (vehicleType == VehicleType.WING) {
			vehicleFee = WING_EXTRA;
		} else if (vehicleType == VehicleType.REFRIGERATED) {
			vehicleFee = REFRIGERATED_EXTRA;
		}

		int cargoFee = 0;
		if (cargoType != null) {
			if (cargoType.contains("냉장") || cargoType.contains("냉동")) {
				cargoFee = COLD_CARGO_EXTRA;
			} else if (cargoType.contains("파손")) {
				cargoFee = FRAGILE_CARGO_EXTRA;
			}
		}

		int sum = BASE_FEE + distanceFee + tonnageFee + vehicleFee + cargoFee;
		int total = (int) (Math.ceil(sum / 100.0) * 100); // 100원 단위 올림
		return new Breakdown(BASE_FEE, distanceFee, tonnageFee, vehicleFee, cargoFee, total);
	}

	private static int multiply(BigDecimal value, int unit) {
		if (value == null || value.signum() <= 0) {
			return 0;
		}
		return value.multiply(BigDecimal.valueOf(unit)).setScale(0, RoundingMode.HALF_UP).intValue();
	}
}
