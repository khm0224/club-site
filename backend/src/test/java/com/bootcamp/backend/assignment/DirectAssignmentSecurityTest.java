package com.bootcamp.backend.assignment;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * P3-5b 경로 권한 (SecurityConfig 의 /api/requests/** COMPANY): 직접 배차 · 후보 기사 목록은 COMPANY 만.
 * 없는 번호로 부름 → 권한을 통과하면 서비스의 404, 막히면 403 (DB 는 바뀌지 않음)
 */
class DirectAssignmentSecurityTest extends Ver18SpringTest {

	private static final String MISSING = "/999999999";

	@Test
	void 기사는_직접_배차_후보_목록을_부를_수_없다_403() throws Exception {
		String driver = login("choi@test.com");
		assertEquals(403, post("/api/requests" + MISSING + "/assignments", "{\"driverId\":1}", driver).status());
		assertEquals(403, get("/api/requests" + MISSING + "/assignable-drivers", driver).status());
	}

	@Test
	void 기사는_회사_배차_취소를_부를_수_없다_403_화주는_서비스까지_404() throws Exception {
		String driver = login("choi@test.com");
		assertEquals(403, post("/api/requests" + MISSING + "/assignments" + MISSING + "/cancel",
				"{\"reason\":\"x\"}", driver).status());

		String company = login("hwaju@test.com");
		Res cancel = post("/api/requests" + MISSING + "/assignments" + MISSING + "/cancel", "{\"reason\":\"x\"}",
				company);
		assertEquals(404, cancel.status(), cancel.body());
		assertEquals("배차를 찾을 수 없습니다.", field(cancel.body(), "message"));
	}

	@Test
	void 화주는_직접_배차_후보_목록_경로까지_들어간다() throws Exception {
		String company = login("hwaju@test.com");
		Res assign = post("/api/requests" + MISSING + "/assignments", "{\"driverId\":1}", company);
		assertEquals(404, assign.status(), assign.body());
		assertEquals("요청을 찾을 수 없습니다.", field(assign.body(), "message"));
		Res list = get("/api/requests" + MISSING + "/assignable-drivers", company);
		assertEquals(404, list.status(), list.body());
		assertEquals("요청을 찾을 수 없습니다.", field(list.body(), "message"));
	}
}
