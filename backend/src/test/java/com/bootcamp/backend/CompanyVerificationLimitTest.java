package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.common.util.BusinessNumbers;
import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * REPORT 7: 회사(사업자) 인증은 회원 기준 1시간에 5번까지 실패할 수 있고, 그다음부터 1시간 잠금 (429).
 * 실패 화면 · 문구(어느 항목이 틀렸는지)는 시연용이라 그대로.
 */
class CompanyVerificationLimitTest extends Ver18SpringTest {

	/** 시연용 명의 조회에 박화주 이름으로 등록된 번호 */
	private static final String PHONE = "010-6666-6666";

	@Test
	void 다섯_번_실패하면_그다음부터_잠긴다_다른_회원은_그대로() throws Exception {
		String token = phoneVerifiedCompanyUser("company-limit");
		String body = "{\"openDate\":\"2020-01-01\",\"representativeName\":\"박화주\"}";
		for (int i = 1; i <= 5; i++) {
			Res r = post("/api/verifications/company", body, token);
			assertEquals(200, r.status(), i + "번째: " + r.body());
			assertEquals("REJECTED", field(r.body(), "status"));
			// 실패 사유 문구는 그대로 보임
			assertTrue(r.body().contains("가입한 사업자번호가 확인되지 않습니다"), r.body());
		}
		Res locked = post("/api/verifications/company", body, token);
		assertEquals(429, locked.status(), locked.body());
		assertEquals("사업자 인증을 여러 번 실패했습니다. 1시간 후 다시 시도해 주세요.", field(locked.body(), "message"));

		Res other = post("/api/verifications/company", body, phoneVerifiedCompanyUser("company-limit-other"));
		assertEquals(200, other.status(), "다른 회원은 따로 셈: " + other.body());
	}

	/** 등록부에 없는 새 사업자번호로 회사 가입 (이름 박화주) + 본인인증까지 */
	private String phoneVerifiedCompanyUser(String prefix) throws Exception {
		String email = prefix + "-" + System.nanoTime() + "@test.com";
		Res signup = post("/api/auth/signup/company", "{\"email\":\"" + email + "\",\"password\":\"password123\","
				+ "\"name\":\"박화주\",\"phone\":\"" + PHONE + "\",\"companyName\":\"한도물산\",\"businessNumber\":\""
				+ randomBusinessNumber() + "\",\"agreeTerms\":true,\"agreePrivacy\":true}", null);
		assertEquals(201, signup.status(), signup.body());
		String token = login(email);
		Res sent = post("/api/verifications/phone/request", "{\"phone\":\"" + PHONE + "\"}", token);
		assertEquals(200, sent.status(), sent.body());
		Res ok = post("/api/verifications/phone/confirm",
				"{\"phone\":\"" + PHONE + "\",\"code\":\"" + field(sent.body(), "demoCode") + "\"}", token);
		assertEquals(200, ok.status(), ok.body());
		return token;
	}

	private static String randomBusinessNumber() {
		for (int tries = 0; tries < 100; tries++) {
			String head = String.format("%09d", Math.floorMod(System.nanoTime() + tries * 7919L, 1_000_000_000L));
			for (int last = 0; last <= 9; last++) {
				if (BusinessNumbers.isValid(head + last)) {
					return head + last;
				}
			}
		}
		throw new AssertionError("검증번호를 못 찾음");
	}
}
