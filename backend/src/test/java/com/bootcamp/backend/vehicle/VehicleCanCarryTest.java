package com.bootcamp.backend.vehicle;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.util.EnumSet;
import java.util.Map;
import java.util.Set;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.test.util.ReflectionTestUtils;

import com.bootcamp.backend.vehicle.entity.Vehicle;
import com.bootcamp.backend.vehicle.entity.VehicleStatus;
import com.bootcamp.backend.vehicle.entity.VehicleType;
import com.bootcamp.backend.request.entity.CargoTemperature;

/** P3-2 ②③ 차종 대체 표 · 톤수 · 리프트 (스프링 없이) */
class VehicleCanCarryTest {

	private static final BigDecimal FIVE = new BigDecimal("5.00");

	/** 요청 차종(null = 무관) → 갈 수 있는 차 (2차_내용 P3-2 표) */
	private static final Map<VehicleType, Set<VehicleType>> TABLE = Map.of(
			VehicleType.CARGO, EnumSet.of(VehicleType.CARGO),
			VehicleType.BOX, EnumSet.of(VehicleType.BOX, VehicleType.WING_BODY),
			VehicleType.WING_BODY, EnumSet.of(VehicleType.WING_BODY),
			VehicleType.REFRIGERATED, EnumSet.of(VehicleType.REFRIGERATED, VehicleType.DUAL_TEMP_BOX),
			VehicleType.FREEZER, EnumSet.of(VehicleType.FREEZER, VehicleType.DUAL_TEMP_BOX),
			VehicleType.REFRIGERATED_WING_BODY, EnumSet.of(VehicleType.REFRIGERATED_WING_BODY, VehicleType.DUAL_TEMP_WING_BODY),
			VehicleType.FREEZER_WING_BODY, EnumSet.of(VehicleType.FREEZER_WING_BODY, VehicleType.DUAL_TEMP_WING_BODY),
			VehicleType.DUAL_TEMP_BOX, EnumSet.of(VehicleType.DUAL_TEMP_BOX),
			VehicleType.DUAL_TEMP_WING_BODY, EnumSet.of(VehicleType.DUAL_TEMP_WING_BODY));

	static Stream<Arguments> matrix() {
		Stream.Builder<Arguments> b = Stream.builder();
		for (VehicleType vehicle : VehicleType.values()) {
			b.add(Arguments.of(null, vehicle, true));
			for (VehicleType required : VehicleType.values()) {
				b.add(Arguments.of(required, vehicle, TABLE.get(required).contains(vehicle)));
			}
		}
		return b.build();
	}

	@ParameterizedTest(name = "요청 {0} · 차량 {1} → {2}")
	@MethodSource("matrix")
	void 차종_대체_표(VehicleType required, VehicleType vehicleType, boolean expected) {
		assertEquals(expected, vehicle(vehicleType, FIVE, false).canCarry(required, FIVE, false));
	}

	static Stream<Arguments> temperatures() {
		Stream.Builder<Arguments> cases = Stream.builder();
		for (CargoTemperature temperature : CargoTemperature.values()) {
			Set<VehicleType> allowed = switch (temperature) {
				case CHILLED -> EnumSet.of(VehicleType.REFRIGERATED, VehicleType.REFRIGERATED_WING_BODY, VehicleType.DUAL_TEMP_BOX, VehicleType.DUAL_TEMP_WING_BODY);
				case FROZEN -> EnumSet.of(VehicleType.FREEZER, VehicleType.FREEZER_WING_BODY, VehicleType.DUAL_TEMP_BOX, VehicleType.DUAL_TEMP_WING_BODY);
				case AMBIENT -> EnumSet.allOf(VehicleType.class);
			};
			for (VehicleType actual : VehicleType.values()) {
				cases.add(Arguments.of(temperature, null, actual, allowed.contains(actual)));
				for (VehicleType required : VehicleType.values()) {
					cases.add(Arguments.of(temperature, required, actual,
							allowed.contains(actual) && TABLE.get(required).contains(actual)));
				}
			}
		}
		return cases.build();
	}

	@ParameterizedTest(name = "온도 {0} · 요청 {1} · 차량 {2} → {3}")
	@MethodSource("temperatures")
	void 온도와_차종을_함께_검사한다(CargoTemperature temperature, VehicleType required, VehicleType actual, boolean expected) {
		assertEquals(expected, vehicle(actual, FIVE, false).canCarry(required, FIVE, false, temperature));
	}

	@Test
	void 리프트가_필요한데_없으면_불가() {
		assertFalse(vehicle(VehicleType.BOX, FIVE, false).canCarry(VehicleType.BOX, FIVE, true));
	}

	@Test
	void 리프트가_필요하고_있으면_가능() {
		assertTrue(vehicle(VehicleType.BOX, FIVE, true).canCarry(VehicleType.BOX, FIVE, true));
	}

	@Test
	void 리프트가_필요_없으면_있어도_가능() {
		assertTrue(vehicle(VehicleType.BOX, FIVE, true).canCarry(VehicleType.BOX, FIVE, false));
	}

	@Test
	void 톤수가_모자라면_불가() {
		assertFalse(vehicle(VehicleType.CARGO, new BigDecimal("4.99"), false).canCarry(VehicleType.CARGO, FIVE, false));
	}

	@Test
	void 톤수가_같으면_가능() {
		assertTrue(vehicle(VehicleType.CARGO, new BigDecimal("5"), false).canCarry(VehicleType.CARGO, FIVE, false));
	}

	@Test
	void 운행_가능_상태가_아니면_불가() {
		Vehicle v = vehicle(VehicleType.CARGO, FIVE, false);
		v.changeStatus(VehicleStatus.MAINTENANCE);
		assertFalse(v.canCarry(VehicleType.CARGO, FIVE, false));
	}

	private static Vehicle vehicle(VehicleType type, BigDecimal tonnage, boolean lift) {
		Vehicle v = Vehicle.ofDriver(null, "테스트00가0000", type, tonnage);
		// 리프트 입력은 P3-7(차량 등록 보강) 담당 → 여기서는 필드만 채움
		ReflectionTestUtils.setField(v, "lift", lift);
		return v;
	}
}
