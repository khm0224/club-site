package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.math.BigDecimal;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.request.entity.CargoTemperature;
import com.bootcamp.backend.request.service.FeeCalculator;
import com.bootcamp.backend.vehicle.entity.VehicleType;

/** P0: 1차 금액 그대로, 할증 판단만 칸 값(온도 · 파손 주의)으로. 2차 기준 테스트는 P2-3 이 다시 씀 */
class FeeCalculatorTest {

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
}
