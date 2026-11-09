package com.bootcamp.backend.verification;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.user.entity.AffiliationType;
import com.bootcamp.backend.vehicle.entity.OwnerType;
import com.bootcamp.backend.vehicle.entity.VehicleType;
import com.bootcamp.backend.verification.registry.MockRegistry;
import com.bootcamp.backend.verification.registry.RegistryData.Owner;
import com.bootcamp.backend.verification.registry.RegistryData.OwnerKind;
import com.bootcamp.backend.verification.registry.RegistryData.Usage;
import com.bootcamp.backend.verification.registry.RegistryData.Vehicle;
import com.bootcamp.backend.verification.rule.VehicleOwnershipRule;
import com.bootcamp.backend.verification.rule.VehicleOwnershipRule.Decision;
import com.bootcamp.backend.verification.rule.VehicleOwnershipRule.DriverProfile;

/** 로드맵 3-2 표 · 7단계 4번 · 10장 차량 시나리오 */
class VehicleOwnershipRuleTest {

	private static final String HANBIT = "2208162517";

	private final MockRegistry registry = new MockRegistry();

	// 승인된 기사 4명 (10장)
	private static final DriverProfile 최직영 = new DriverProfile("최직영", false, Map.of(HANBIT, AffiliationType.DIRECT));
	private static final DriverProfile 김지입 = new DriverProfile("김지입", true, Map.of(HANBIT, AffiliationType.JIIP));
	private static final DriverProfile 박개인 = new DriverProfile("박개인", true, Map.of());
	private static final DriverProfile 정혼합 = new DriverProfile("정혼합", true, Map.of(HANBIT, AffiliationType.DIRECT));

	private Vehicle car(String plate) {
		return registry.vehicle(plate).orElseThrow();
	}

	private static void assertFail(Decision d, String message) {
		assertFalse(d.allowed(), "허용되면 안 됨: " + d);
		assertEquals(message, d.failMessage());
	}

	@Test
	void 레지스트리_차량_제원() {
		Vehicle v = car("경기12바3456");
		assertEquals(VehicleType.CARGO, v.vehicleType());
		assertEquals(0, v.tonnage().compareTo(new BigDecimal("5")));
	}

	@Test
	void 직영은_회사_차만() {
		Decision d = VehicleOwnershipRule.decide(car("경기12바3456"), 최직영);
		assertTrue(d.allowed());
		assertEquals(OwnerType.COMPANY, d.ownerType());
		assertEquals(HANBIT, d.companyBusinessNumber());

		assertFail(VehicleOwnershipRule.decide(car("경기34사5678"), 최직영), "이 차량의 수탁 차주가 본인이 아닙니다.");
		assertFail(VehicleOwnershipRule.decide(car("서울56아7890"), 최직영), "차량 명의자가 본인이 아닙니다.");
	}

	@Test
	void 지입은_본인이_수탁_차주인_지입_차만() {
		Decision d = VehicleOwnershipRule.decide(car("경기34사5678"), 김지입);
		assertTrue(d.allowed());
		assertEquals(OwnerType.COMPANY, d.ownerType());

		assertFail(VehicleOwnershipRule.decide(car("경기12바3456"), 김지입), "지입 기사는 본인이 수탁 차주인 차량만 등록할 수 있습니다.");
	}

	@Test
	void 지입_기사는_본인_명의_차를_등록할_수_없다() {
		// 김지입 명의 차가 있다고 가정 (본인 사업자는 있지만 운송사업 허가가 없음)
		Vehicle ownCar = new Vehicle("경기99바9999", Usage.BUSINESS, VehicleType.CARGO, BigDecimal.ONE,
				new Owner(OwnerKind.PERSON, "김지입", null), null);
		assertFail(VehicleOwnershipRule.decide(ownCar, 김지입), "본인 명의 차량은 개인 · 혼합 기사만 등록할 수 있습니다.");
	}

	@Test
	void 개인은_본인_명의_차만() {
		Decision d = VehicleOwnershipRule.decide(car("서울56아7890"), 박개인);
		assertTrue(d.allowed());
		assertEquals(OwnerType.USER, d.ownerType());

		assertFail(VehicleOwnershipRule.decide(car("경기12바3456"), 박개인), "소속된 운송사의 차량이 아닙니다.");
	}

	@Test
	void 혼합은_본인_명의_차와_회사_차_둘_다() {
		assertEquals(OwnerType.USER, VehicleOwnershipRule.decide(car("인천78자1234"), 정혼합).ownerType());
		assertEquals(OwnerType.COMPANY, VehicleOwnershipRule.decide(car("경기56바7890"), 정혼합).ownerType());
	}

	@Test
	void 수탁_차주는_본인인데_직영으로_인증했으면_지입_차를_못_쓴다() {
		DriverProfile 김지입_직영으로_인증 = new DriverProfile("김지입", true, Map.of(HANBIT, AffiliationType.DIRECT));
		assertFail(VehicleOwnershipRule.decide(car("경기34사5678"), 김지입_직영으로_인증),
				"지입 차량은 지입 소속으로 인증한 기사만 등록할 수 있습니다.");
	}
}
