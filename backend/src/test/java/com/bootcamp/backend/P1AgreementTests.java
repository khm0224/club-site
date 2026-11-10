package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Connection;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.common.policy.PolicyVersions;
import com.bootcamp.backend.support.Ver18Database;
import com.bootcamp.backend.support.Ver18SpringTest;

/** P1-6 S4 약관 · 개인정보 동의 (2차_내용 3장) */
class P1AgreementTests extends Ver18SpringTest {

	private static final String NEED_AGREE = "이용약관과 개인정보 수집 · 이용에 동의해 주세요.";

	@Test
	void 원문은_로그인_없이_지금_버전으로_보인다() throws Exception {
		Res terms = get("/api/policies/terms", null);
		assertEquals(200, terms.status(), terms.body());
		assertEquals(PolicyVersions.TERMS, field(terms.body(), "version"));
		assertTrue(terms.body().contains("이용약관"), terms.body());

		Res privacy = get("/api/policies/privacy?version=" + PolicyVersions.PRIVACY, null);
		assertEquals(200, privacy.status(), privacy.body());
		assertTrue(privacy.body().contains("수집하는 항목"), privacy.body());

		assertEquals(404, get("/api/policies/terms?version=1999-01-01", null).status(), "없는 버전");
		assertEquals(404, get("/api/policies/terms?version=..%2F..%2Fapplication", null).status(), "경로 조작 차단");
		assertEquals(404, get("/api/policies/refund", null).status(), "없는 문서");
	}

	@Test
	void 둘_중_하나라도_동의_안_하면_가입_400() throws Exception {
		for (String agree : new String[] { "\"agreeTerms\":true", "\"agreePrivacy\":true", "\"agreeTerms\":false,\"agreePrivacy\":false" }) {
			String email = "p1-agree-" + System.nanoTime() + "@test.com";
			Res r = post("/api/auth/signup/personal", "{\"email\":\"" + email + "\",\"password\":\"password123\","
					+ "\"name\":\"동의테스트\"," + agree + "}", null);
			assertEquals(400, r.status(), agree + " → " + r.body());
			assertEquals(NEED_AGREE, field(r.body(), "message"), agree);
		}

		// 회사 · 기사 가입도 같은 규칙 (개인정보 동의만 빠짐)
		Res company = post("/api/auth/signup/company", "{\"email\":\"p1-agree-c-" + System.nanoTime()
				+ "@test.com\",\"password\":\"password123\",\"name\":\"동의테스트\",\"companyName\":\"동의물산\","
				+ "\"businessNumber\":\"123-45-67890\",\"agreeTerms\":true}", null);
		assertEquals(400, company.status(), company.body());
		assertEquals(NEED_AGREE, field(company.body(), "message"));
		Res driver = post("/api/auth/signup/driver", "{\"email\":\"p1-agree-d-" + System.nanoTime()
				+ "@test.com\",\"password\":\"password123\",\"name\":\"동의테스트\",\"licenseNumber\":\"11-00-000000-00\","
				+ "\"agreeTerms\":true}", null);
		assertEquals(400, driver.status(), driver.body());
		assertEquals(NEED_AGREE, field(driver.body(), "message"));
	}

	@Test
	void 가입하면_동의_시각과_버전이_저장된다() throws Exception {
		String email = "p1-agree-ok-" + System.nanoTime() + "@test.com";
		Res r = post("/api/auth/signup/personal", "{\"email\":\"" + email + "\",\"password\":\"password123\","
				+ "\"name\":\"동의함\",\"agreeTerms\":true,\"agreePrivacy\":true}", null);
		assertEquals(201, r.status(), r.body());

		try (Connection c = Ver18Database.get().getPostgresDatabase().getConnection();
				var st = c.prepareStatement("select terms_version, privacy_version,"
						+ " (terms_agreed_at is not null and privacy_agreed_at is not null)::text from users where email = ?")) {
			st.setString(1, email);
			var rs = st.executeQuery();
			assertTrue(rs.next());
			assertEquals(PolicyVersions.TERMS, rs.getString(1));
			assertEquals(PolicyVersions.PRIVACY, rs.getString(2));
			assertEquals("true", rs.getString(3));
		}
	}
}
