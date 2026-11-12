package com.bootcamp.backend.assignment;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * P3-4 경로 권한 (SecurityConfig): 선정 · 거절은 COMPANY 만, 기사 지원은 DRIVER 만.
 * 없는 번호로 부름 → 권한을 통과하면 서비스의 404, 막히면 403 (DB 는 바뀌지 않음)
 */
class ApplicationReviewSecurityTest extends Ver18SpringTest {

	private static final String MISSING = "/999999999";

	@Test
	void 기사는_선정_거절을_부를_수_없다_403() throws Exception {
		String driver = login("choi@test.com");
		assertEquals(403, post("/api/applications" + MISSING + "/select", "{}", driver).status());
		assertEquals(403, post("/api/applications" + MISSING + "/reject", "{\"reason\":\"x\"}", driver).status());
		assertEquals(403, get("/api/requests" + MISSING + "/applications", driver).status());
	}

	@Test
	void 화주는_선정_거절_목록_경로까지_들어가고_기사_지원은_403() throws Exception {
		String company = login("hwaju@test.com");
		Res select = post("/api/applications" + MISSING + "/select", "{}", company);
		assertEquals(404, select.status(), select.body());
		assertEquals("지원서를 찾을 수 없습니다.", field(select.body(), "message"));
		Res reject = post("/api/applications" + MISSING + "/reject", "{\"reason\":\"x\"}", company);
		assertEquals(404, reject.status(), reject.body());
		Res list = get("/api/requests" + MISSING + "/applications", company);
		assertEquals(404, list.status(), list.body());

		assertEquals(403, post("/api/requests" + MISSING + "/applications", "{}", company).status());
	}
}
