package com.bootcamp.backend.request.service;

import java.math.BigDecimal;
import java.math.RoundingMode;

import com.bootcamp.backend.request.entity.CargoTemperature;
import com.bootcamp.backend.request.entity.TripType;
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
	public static final int REFRIGERATED_EXTRA = 30_000; // 냉장·냉동 탑차 및 윙바디. 온도 할증과 별개이며 윙바디 할증을 중복하지 않음.
	public static final int COLD_CARGO_EXTRA = 20_000; // 온도: 냉장 · 냉동 (10번 #6 에서 확정)
	public static final int FRAGILE_CARGO_EXTRA = 15_000; // 취급 주의: 파손
	public static final int STOP_EXTRA = 20_000; // 사용자 경유지 1곳당. 별도 납품지·복귀지는 제외.
	public static final int URGENT_RATE_PERCENT = 20; // 긴급: (기본 + 거리 − 왕복 할인 + 톤수)의 20% (10번 #7)
	public static final int ROUND_TRIP_DISCOUNT_PERCENT = 20; // 왕복: 거리 요금의 20% 할인 (10번 #8)

	private FeeCalculator() {
	}

	/** 항목별 금액. 왕복 할인은 양수로 담고 합계에서 뺍니다 (기존 칸 이름 · 순서는 그대로, 새 칸은 뒤에) */
	public record Breakdown(int baseFee, int distanceFee, int tonnageFee, int vehicleFee, int cargoFee, int total,
			int stopFee, int urgentFee, int roundTripDiscount) {
	}

	/** 편도 · 경유 없음 · 긴급 아님 (기존 호출) */
	public static int calculate(BigDecimal distanceKm, BigDecimal requiredTonnage, VehicleType vehicleType,
			CargoTemperature temperature, boolean fragile) {
		return breakdown(distanceKm, requiredTonnage, vehicleType, temperature, fragile).total();
	}

	public static int calculate(BigDecimal distanceKm, BigDecimal requiredTonnage, VehicleType vehicleType,
			CargoTemperature temperature, boolean fragile, TripType tripType, int stopCount, boolean urgent) {
		return breakdown(distanceKm, requiredTonnage, vehicleType, temperature, fragile, tripType, stopCount, urgent)
				.total();
	}

	/** 편도 · 경유 없음 · 긴급 아님 (기존 호출) */
	public static Breakdown breakdown(BigDecimal distanceKm, BigDecimal requiredTonnage, VehicleType vehicleType,
			CargoTemperature temperature, boolean fragile) {
		return breakdown(distanceKm, requiredTonnage, vehicleType, temperature, fragile, TripType.ONE_WAY, 0, false);
	}

	/** tripType 이 null 이면 편도, stopCount 가 음수면 0곳 */
	public static Breakdown breakdown(BigDecimal distanceKm, BigDecimal requiredTonnage, VehicleType vehicleType,
			CargoTemperature temperature, boolean fragile, TripType tripType, int stopCount, boolean urgent) {
		boolean roundTrip = tripType == TripType.ROUND_TRIP;
		int distanceFee = multiply(distanceKm, PER_KM);
		int tonnageFee = multiply(requiredTonnage, PER_TON);

		int vehicleFee = 0;
		if (vehicleType == VehicleType.WING_BODY) {
			vehicleFee = WING_EXTRA;
		} else if ((vehicleType != null && vehicleType.isTemperatureControlled())
				|| (vehicleType == null && (temperature == CargoTemperature.CHILLED || temperature == CargoTemperature.FROZEN))) {
			// 저온 차종 무관도 저온 차량이 필수이므로 동일한 저온 차량 추가금을 적용한다.
			vehicleFee = REFRIGERATED_EXTRA;
		}

		// 1차와 같은 합산 방식 (냉장 · 냉동이면 파손 할증은 붙지 않음) → 중복 여부는 10번 #6 에서 확정
		int cargoFee = 0;
		if (temperature == CargoTemperature.CHILLED || temperature == CargoTemperature.FROZEN) {
			cargoFee = COLD_CARGO_EXTRA;
		} else if (fragile) {
			cargoFee = FRAGILE_CARGO_EXTRA;
		}

		// 왕복: 전체 구간 거리에 복귀가 들어 있으므로 거리 요금의 20% 할인 = "편도 × 2 × 0.8"
		int roundTripDiscount = roundTrip ? percent(distanceFee, ROUND_TRIP_DISCOUNT_PERCENT) : 0;
		// 실제 사용자 경유지만 받습니다. 납품지는 stopCount에 포함되지 않습니다.
		int chargeableStops = Math.max(0, stopCount);
		int stopFee = STOP_EXTRA * chargeableStops;
		// 긴급은 차종 · 화물 할증에는 붙지 않음
		int urgentFee = urgent
				? percent(BASE_FEE + distanceFee - roundTripDiscount + tonnageFee, URGENT_RATE_PERCENT)
				: 0;

		// 합계는 long 으로 더하고 int 로 줄일 때 넘치면 예외 (조용히 틀린 금액이 나가지 않게)
		long sum = (long) BASE_FEE + distanceFee + tonnageFee + vehicleFee + cargoFee + stopFee + urgentFee
				- roundTripDiscount;
		int total = Math.toIntExact((sum + 99) / 100 * 100); // 100원 단위 올림
		return new Breakdown(BASE_FEE, distanceFee, tonnageFee, vehicleFee, cargoFee, total, stopFee, urgentFee,
				roundTripDiscount);
	}

	/** amount × percent / 100, 원 단위 반올림 (HALF_UP) */
	private static int percent(int amount, int percent) {
		return BigDecimal.valueOf((long) amount * percent).divide(BigDecimal.valueOf(100), 0, RoundingMode.HALF_UP)
				.intValueExact();
	}

	private static int multiply(BigDecimal value, int unit) {
		if (value == null || value.signum() <= 0) {
			return 0;
		}
		return value.multiply(BigDecimal.valueOf(unit)).setScale(0, RoundingMode.HALF_UP).intValueExact();
	}
}
