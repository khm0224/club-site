package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.math.BigDecimal;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.request.service.FeeCalculator;
import com.bootcamp.backend.vehicle.entity.VehicleType;

class FeeCalculatorTest {

	@Test
	void 기본요금_거리_톤수_화물할증을_합산한다() {
		// 기본 50,000 + 거리 10km × 1,500 + 1톤 × 20,000 + 파손주의 15,000
		int fee = FeeCalculator.calculate(new BigDecimal("10"), new BigDecimal("1"), VehicleType.CARGO, "파손주의");
		assertEquals(100_000, fee);
	}

	@Test
	void 냉동탑차는_할증이_붙고_100원_단위로_올림한다() {
		// 50,000 + 3.3km × 1,500(4,950) + 2.5톤 × 20,000(50,000) + 냉동탑차 30,000 = 134,950 → 135,000
		int fee = FeeCalculator.calculate(new BigDecimal("3.3"), new BigDecimal("2.5"), VehicleType.REFRIGERATED, "일반");
		assertEquals(135_000, fee);
	}
}
