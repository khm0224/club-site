package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.math.BigDecimal;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.request.entity.CargoTemperature;
import com.bootcamp.backend.request.entity.TripType;
import com.bootcamp.backend.request.service.FeeCalculator;
import com.bootcamp.backend.request.service.FeeCalculator.Breakdown;
import com.bootcamp.backend.vehicle.entity.VehicleType;

/** P0: 1차 금액 그대로, 할증 판단만 칸 값(온도 · 파손 주의)으로. 2차 기준 테스트는 P2-3 이 다시 씀 */
class FeeCalculatorTest {

	@Test
	void 저온_차종무관도_필수_저온차량_추가금은_유지한다() {
		for (CargoTemperature temperature : new CargoTemperature[]{CargoTemperature.CHILLED, CargoTemperature.FROZEN}) {
			Breakdown result = FeeCalculator.breakdown(new BigDecimal("10"), BigDecimal.ONE, null, temperature, false);
			assertEquals(30_000, result.vehicleFee());
			assertEquals(20_000, result.cargoFee());
			assertEquals(135_000, result.total());
		}
	}

	@Test
	void 냉장냉동_윙바디는_저온차종_3만원과_온도_2만원을_한번씩만_가산한다() {
		for (VehicleType type : new VehicleType[]{VehicleType.REFRIGERATED_WING_BODY, VehicleType.FREEZER_WING_BODY, VehicleType.DUAL_TEMP_BOX, VehicleType.DUAL_TEMP_WING_BODY}) {
			CargoTemperature temperature = type == VehicleType.REFRIGERATED_WING_BODY ? CargoTemperature.CHILLED : CargoTemperature.FROZEN;
			Breakdown result = FeeCalculator.breakdown(new BigDecimal("10"), BigDecimal.ONE, type, temperature, false);
			assertEquals(30_000, result.vehicleFee());
			assertEquals(20_000, result.cargoFee());
			assertEquals(135_000, result.total());
		}
	}

	@Test
	void 기본요금_거리_톤수_파손할증을_합산한다() {
		// 기본 50,000 + 거리 10km × 1,500 + 1톤 × 20,000 + 파손 주의 15,000
		int fee = FeeCalculator.calculate(new BigDecimal("10"), new BigDecimal("1"), VehicleType.CARGO,
				CargoTemperature.AMBIENT, true);
		assertEquals(100_000, fee);
	}

	@Test
	void 냉장탑차는_할증이_붙고_100원_단위로_올림한다() {
		// 50,000 + 3.3km × 1,500(4,950) + 2.5톤 × 20,000(50,000) + 냉장탑차 30,000 = 134,950 → 135,000
		int fee = FeeCalculator.calculate(new BigDecimal("3.3"), new BigDecimal("2.5"), VehicleType.REFRIGERATED,
				CargoTemperature.AMBIENT, false);
		assertEquals(135_000, fee);
	}

	@Test
	void 화물_이름이_아니라_온도_칸으로_냉장_할증을_판단한다() {
		// 50,000 + 10km(15,000) + 1톤(20,000) + 냉장탑차 30,000 + 냉장 화물 20,000 = 135,000
		int fee = FeeCalculator.calculate(new BigDecimal("10"), new BigDecimal("1"), VehicleType.REFRIGERATED,
				CargoTemperature.CHILLED, false);
		assertEquals(135_000, fee);
	}

	// ===== P4 2단계: 경유 할증 · 왕복 할인 · 긴급 (계획 5-2) =====

	private static Breakdown fee(String km, String ton, VehicleType vehicle, CargoTemperature temperature,
			TripType tripType, int stops, boolean urgent) {
		return FeeCalculator.breakdown(new BigDecimal(km), new BigDecimal(ton), vehicle, temperature, false, tripType,
				stops, urgent);
	}

	@Test
	void 경유지_1곳은_2만원이_붙는다() {
		// 50,000 + 10km(15,000) + 1톤(20,000) + 경유 1곳(20,000)
		Breakdown b = fee("10", "1", VehicleType.CARGO, CargoTemperature.AMBIENT, TripType.ONE_WAY, 1, false);
		assertEquals(105_000, b.total());
		assertEquals(20_000, b.stopFee());
		assertEquals(0, b.urgentFee());
		assertEquals(0, b.roundTripDiscount());
	}

	@Test
	void 경유지_2곳은_4만원이_붙는다() {
		Breakdown b = fee("10", "1", VehicleType.CARGO, CargoTemperature.AMBIENT, TripType.ONE_WAY, 2, false);
		assertEquals(125_000, b.total());
		assertEquals(40_000, b.stopFee());
	}

	@Test
	void 왕복은_거리요금을_20퍼센트_깎고_납품지는_경유지에_포함하지_않는다() {
		// 납품지 C는 별도이므로 사용자 경유지가 없으면 stopCount=0입니다.
		Breakdown b = fee("100", "5", VehicleType.CARGO, CargoTemperature.AMBIENT, TripType.ROUND_TRIP, 0, false);
		assertEquals(270_000, b.total());
		assertEquals(30_000, b.roundTripDiscount());
		assertEquals(0, b.stopFee());
		assertEquals(150_000, b.distanceFee(), "거리 요금 칸은 할인 전 금액 그대로");
	}

	@Test
	void 왕복의_사용자_경유지는_할증한다() {
		Breakdown b = fee("100", "5", VehicleType.CARGO, CargoTemperature.AMBIENT, TripType.ROUND_TRIP, 1, false);
		assertEquals(290_000, b.total());
		assertEquals(20_000, b.stopFee());
	}

	@Test
	void 긴급은_기본_거리_톤수의_20퍼센트다() {
		// (50,000 + 150,000 + 100,000) × 20% = 60,000
		Breakdown b = fee("100", "5", VehicleType.CARGO, CargoTemperature.AMBIENT, TripType.ONE_WAY, 0, true);
		assertEquals(360_000, b.total());
		assertEquals(60_000, b.urgentFee());
	}

	@Test
	void 긴급은_차종_화물_할증에는_붙지_않는다() {
		// (50,000 + 15,000 + 20,000) × 20% = 17,000, 냉장탑차 30,000 · 냉장 화물 20,000 은 할증 밖
		Breakdown b = fee("10", "1", VehicleType.REFRIGERATED, CargoTemperature.CHILLED, TripType.ONE_WAY, 0, true);
		assertEquals(152_000, b.total());
		assertEquals(17_000, b.urgentFee());
	}

	@Test
	void 긴급과_왕복이_겹치면_할인된_거리요금에_붙는다() {
		// (50,000 + 150,000 − 30,000 + 100,000) × 20% = 54,000
		Breakdown b = fee("100", "5", VehicleType.CARGO, CargoTemperature.AMBIENT, TripType.ROUND_TRIP, 0, true);
		assertEquals(324_000, b.total());
		assertEquals(54_000, b.urgentFee());
		assertEquals(30_000, b.roundTripDiscount());
	}

	@Test
	void 할증_뒤에도_100원_단위로_올린다() {
		// 50,000 + 4,950 + 50,000 = 104,950 → 긴급 20,990 → 합 125,940 → 126,000
		Breakdown b = fee("3.3", "2.5", VehicleType.CARGO, CargoTemperature.AMBIENT, TripType.ONE_WAY, 0, true);
		assertEquals(20_990, b.urgentFee());
		assertEquals(126_000, b.total());
	}

	@Test
	void 새_인자_없이_부르면_금액이_그대로다() {
		assertEquals(100_000, FeeCalculator.calculate(new BigDecimal("10"), new BigDecimal("1"), VehicleType.CARGO,
				CargoTemperature.AMBIENT, true));
		assertEquals(135_000, FeeCalculator.calculate(new BigDecimal("3.3"), new BigDecimal("2.5"),
				VehicleType.REFRIGERATED, CargoTemperature.AMBIENT, false));
		assertEquals(135_000, FeeCalculator.calculate(new BigDecimal("10"), new BigDecimal("1"),
				VehicleType.REFRIGERATED, CargoTemperature.CHILLED, false));
		Breakdown b = FeeCalculator.breakdown(new BigDecimal("10"), new BigDecimal("1"), VehicleType.CARGO,
				CargoTemperature.AMBIENT, true);
		assertEquals(0, b.stopFee());
		assertEquals(0, b.urgentFee());
		assertEquals(0, b.roundTripDiscount());
	}

	@Test
	void 구분이_없으면_편도이고_음수_경유는_0곳이다() {
		Breakdown none = fee("100", "5", VehicleType.CARGO, CargoTemperature.AMBIENT, null, -1, false);
		assertEquals(300_000, none.total());
		assertEquals(0, none.roundTripDiscount());
		assertEquals(0, none.stopFee());
		assertEquals(none.total(), FeeCalculator.calculate(new BigDecimal("100"), new BigDecimal("5"), VehicleType.CARGO,
				CargoTemperature.AMBIENT, false, null, -1, false));
	}
}
