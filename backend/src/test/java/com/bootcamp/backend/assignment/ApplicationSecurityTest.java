package com.bootcamp.backend.assignment;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * P3-3 경로 권한 (SecurityConfig C 블록 두 줄). 실제 서버로 요청하지만 데이터는 쓰지 않음:
 * 없는 번호로 보내서 "403 이 아니라 서비스까지 와서 404" 인지만 봄.
 */
class ApplicationSecurityTest extends Ver18SpringTest {

	private static final String MISSING = "/999999999";

	@Test
	void 기사는_지원_경로까지_들어간다_없는_요청은_404() throws Exception {
		String driver = login("choi@test.com");
		Res r = post("/api/requests" + MISSING + "/applications", "{}", driver);
		assertEquals(404, r.status(), r.body());
		assertEquals("요청을 찾을 수 없습니다.", field(r.body(), "message"));
	}

	@Test
	void 화주는_지원할_수_없다_403() throws Exception {
		String company = login("hwaju@test.com");
		assertEquals(403, post("/api/requests" + MISSING + "/applications", "{}", company).status());
		assertEquals(403, get("/api/applications/me", company).status());
		assertEquals(403, post("/api/applications" + MISSING + "/withdraw", null, company).status());
	}

	@Test
	void 기사는_내_지원_목록과_철회_경로를_쓴다() throws Exception {
		String driver = login("choi@test.com");
		Res mine = get("/api/applications/me?page=1&size=12", driver);
		assertEquals(200, mine.status(), mine.body());

		Res withdraw = post("/api/applications" + MISSING + "/withdraw", null, driver);
		assertEquals(404, withdraw.status(), withdraw.body());
		assertEquals("지원서를 찾을 수 없습니다.", field(withdraw.body(), "message"));
	}

	@Test
	void 화주용_지원자_목록_GET_은_기사_규칙에_걸리지_않는다() throws Exception {
		// GET /api/requests/{id}/applications 는 P3-4 화주용 → 기사는 COMPANY 규칙으로 403
		String driver = login("choi@test.com");
		assertEquals(403, get("/api/requests" + MISSING + "/applications", driver).status());
	}
}
