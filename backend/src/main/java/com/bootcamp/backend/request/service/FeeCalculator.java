package com.bootcamp.backend.request.service;

import java.math.BigDecimal;
import java.math.RoundingMode;

import com.bootcamp.backend.request.entity.CargoTemperature;
import com.bootcamp.backend.vehicle.entity.VehicleType;

/**
 * 예상 운임 계산 - 운임 공식은 이 클래스 한 곳에서만 관리합니다.
 *
 * P0: 1차 금액 그대로, 화물 이름 글자 검사(contains("냉장"))만 칸 값(온도 · 파손 주의)으로 바꿈.
 * P2-3 이 2차 기준으로 다시 씀: BOX · FREEZER 차종 할증, 온도 할증 금액, 긴급 할증 (2차_내용 10번 #5~7),
 * P4-3 이 왕복 · 경유 할증 추가.
 */
public final class FeeCalculator {

	public static final int BASE_FEE = 50_000; // 기본 요금
	public static final int PER_KM = 1_500; // km 당
	public static final int PER_TON = 20_000; // 필요 톤수 1톤 당
	public static final int WING_EXTRA = 10_000; // 윙바디
	public static final int REFRIGERATED_EXTRA = 30_000; // 냉장 · 냉동탑차 (1차 금액, 10번 #5 에서 확정)
	public static final int COLD_CARGO_EXTRA = 20_000; // 온도: 냉장 · 냉동 (10번 #6 에서 확정)
	public static final int FRAGILE_CARGO_EXTRA = 15_000; // 취급 주의: 파손

	private FeeCalculator() {
	}

	/** 항목별 금액 */
	public record Breakdown(int baseFee, int distanceFee, int tonnageFee, int vehicleFee, int cargoFee, int total) {
	}

	public static int calculate(BigDecimal distanceKm, BigDecimal requiredTonnage, VehicleType vehicleType,
			CargoTemperature temperature, boolean fragile) {
		return breakdown(distanceKm, requiredTonnage, vehicleType, temperature, fragile).total();
	}

	public static Breakdown breakdown(BigDecimal distanceKm, BigDecimal requiredTonnage, VehicleType vehicleType,
			CargoTemperature temperature, boolean fragile) {
		int distanceFee = multiply(distanceKm, PER_KM);
		int tonnageFee = multiply(requiredTonnage, PER_TON);

		int vehicleFee = 0;
		if (vehicleType == VehicleType.WING_BODY) {
			vehicleFee = WING_EXTRA;
		} else if (vehicleType == VehicleType.REFRIGERATED || vehicleType == VehicleType.FREEZER) {
			vehicleFee = REFRIGERATED_EXTRA;
		}

		// 1차와 같은 합산 방식 (냉장 · 냉동이면 파손 할증은 붙지 않음) → 중복 여부는 10번 #6 에서 확정
		int cargoFee = 0;
		if (temperature == CargoTemperature.CHILLED || temperature == CargoTemperature.FROZEN) {
			cargoFee = COLD_CARGO_EXTRA;
		} else if (fragile) {
			cargoFee = FRAGILE_CARGO_EXTRA;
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
