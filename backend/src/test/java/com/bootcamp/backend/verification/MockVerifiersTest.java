package com.bootcamp.backend.verification;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.time.LocalDate;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.user.entity.AffiliationType;
import com.bootcamp.backend.vehicle.entity.VehicleType;
import com.bootcamp.backend.verification.registry.MockRegistry;
import com.bootcamp.backend.verification.verifier.CheckResult;
import com.bootcamp.backend.verification.verifier.MockVerifiers;
import com.bootcamp.backend.verification.verifier.VehicleVerifier.VehicleCheck;

/** resources/mock/registry.json 그대로 사용 (DB 없음). 시나리오는 로드맵 10장 */
class MockVerifiersTest {

	private static final LocalDate TODAY = LocalDate.of(2026, 11, 4);

	private final MockVerifiers v = new MockVerifiers(new MockRegistry());

	private static void assertFail(CheckResult r, String message) {
		assertFalse(r.passed(), "통과하면 안 됨: " + r);
		assertEquals(message, r.message());
	}

	// ===== 본인인증 =====

	@Test
	void 휴대폰_명의자_실명을_찾는다() {
		assertEquals("김지입", v.findName("010-2222-2222").orElseThrow());
		assertEquals("김지입", v.findName("01022222222").orElseThrow());
		assertTrue(v.findName("010-9999-9999").isEmpty());
	}

	// ===== 운전면허 =====

	@Test
	void 면허_정상() {
		assertTrue(v.verify("11-24-123456-01", LocalDate.of(2029, 5, 1), "김지입", TODAY).passed());
		assertTrue(v.verify("11-24-123456-01", LocalDate.of(2029, 5, 1), "김 지입", TODAY).passed());
	}

	@Test
	void 면허_실패_사유() {
		assertFail(v.verify("11-20-000000-04", null, "정정지", TODAY), "정지된 면허입니다.");
		assertFail(v.verify("11-15-999999-05", null, "한만료", TODAY), "유효기간이 지났습니다.");
		assertFail(v.verify("11-24-123456-01", null, "최직영", TODAY), "이름이 일치하지 않습니다.");
		assertFail(v.verify("11-24-123456-01", LocalDate.of(2030, 1, 1), "김지입", TODAY), "유효기간이 등록 정보와 다릅니다.");
		assertFail(v.verify("11-99-999999-99", null, "김지입", TODAY), "등록되지 않은 면허번호입니다.");
		assertFail(v.verify("1124123456", null, "김지입", TODAY), "면허번호 형식이 올바르지 않습니다. (예: 11-22-123456-01)");
	}

	// ===== 화물운송 자격 =====

	@Test
	void 자격_정상과_이름_불일치() {
		assertTrue(v.verify("2024-001234", "김지입").passed());
		assertFail(v.verify("2024-001234", "최직영"), "이름이 일치하지 않습니다.");
		assertFail(v.verify("2099-000000", "김지입"), "등록되지 않은 자격번호입니다.");
	}

	// ===== 본인 사업자 (기사) =====

	@Test
	void 본인_사업자_정상() {
		assertTrue(v.verifyOwner("1234567891", "김지입").passed());
		assertTrue(v.verifyOwner("123-45-67891", "김지입").passed());
	}

	@Test
	void 본인_사업자_실패_사유() {
		assertFail(v.verifyOwner("1018600006", "폐업자"), "폐업한 사업자입니다.");
		assertFail(v.verifyOwner("1234567891", "최직영"), "대표자가 본인이 아닙니다.");
		assertFail(v.verifyOwner("1234567890", "김지입"), "사업자등록번호가 올바르지 않습니다.");
	}

	// ===== 회사 화주 사업자 인증 =====

	@Test
	void 회사_사업자_인증은_대표자명과_개업일자를_본다() {
		assertTrue(v.verifyAuthenticity("4567890121", "이화주", LocalDate.of(2020, 3, 15)).passed());
		assertFail(v.verifyAuthenticity("4567890121", "이화주", LocalDate.of(2020, 3, 16)), "개업일자가 일치하지 않습니다.");
		assertFail(v.verifyAuthenticity("4567890121", "홍길동", LocalDate.of(2020, 3, 15)), "대표자명이 일치하지 않습니다.");
		assertFail(v.verifyAuthenticity("4567890123", "이화주", LocalDate.of(2020, 3, 15)),
				"가입한 사업자번호가 확인되지 않습니다. 번호가 틀렸다면 새로 가입해 주세요.");
	}

	@Test
	void 사업자_등록_정보로_회사_행을_만들_값을_준다() {
		var b = v.find("220-81-62517").orElseThrow();
		assertEquals("한빛운수", b.name());
		assertEquals("한대표", b.owner());
		assertEquals(LocalDate.of(2010, 4, 1), b.openDate());
	}

	// ===== 소속 운송사 =====

	@Test
	void 운송사_명단_직영과_지입() {
		assertTrue(v.verify("2208162517", AffiliationType.DIRECT, "최직영").passed());
		assertTrue(v.verify("2208162517", AffiliationType.DIRECT, "정혼합").passed());
		assertTrue(v.verify("2208162517", AffiliationType.JIIP, "김지입").passed());
	}

	@Test
	void 운송사_명단_실패_사유() {
		// 김지입이 실수로 "혼합"(직영) 을 고른 경우 (6-2 예시)
		assertFail(v.verify("2208162517", AffiliationType.DIRECT, "김지입"), "한빛운수의 직영 기사 명단에 없습니다.");
		assertFail(v.verify("2208162517", AffiliationType.JIIP, "최직영"), "한빛운수의 위·수탁 차주 명단에 없습니다.");
		assertFail(v.verify("1234567891", AffiliationType.DIRECT, "김지입"), "등록된 운송사가 아닙니다.");
	}

	// ===== 차량 =====

	@Test
	void 차량_정상이면_등록_정보를_돌려준다() {
		VehicleCheck c = v.verify("경기34사5678", VehicleType.WING_BODY, new BigDecimal("5"));
		assertTrue(c.result().passed());
		assertNotNull(c.registered());
		assertEquals("김지입", c.registered().consignee());

		assertTrue(v.verify("경기 34사 5678", VehicleType.WING_BODY, new BigDecimal("5.00")).result().passed());
	}

	@Test
	void 차량_실패_사유() {
		VehicleCheck priv = v.verify("12가3456", VehicleType.CARGO, new BigDecimal("1"));
		assertFail(priv.result(), "자가용 차량은 등록할 수 없습니다. (영업용 노란 번호판만 가능)");
		assertNull(priv.registered());

		assertFail(v.verify("서울56아7890", VehicleType.CARGO, new BigDecimal("1")).result(), "차종 또는 톤수가 등록 정보와 다릅니다.");
		assertFail(v.verify("서울56아7890", VehicleType.REFRIGERATED, new BigDecimal("2.5")).result(), "차종 또는 톤수가 등록 정보와 다릅니다.");
		assertFail(v.verify("서울99아9999", VehicleType.CARGO, new BigDecimal("1")).result(), "등록되지 않은 차량번호입니다.");
		assertFail(v.verify("ABC1234", VehicleType.CARGO, new BigDecimal("1")).result(), "차량번호 형식이 올바르지 않습니다. (예: 경기12바3456)");
	}
}
