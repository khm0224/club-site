package com.bootcamp.backend.assignment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * P3-5a 경로 권한 (SecurityConfig /api/assignments/** = DRIVER) + /pending 이 D 의 GET /{assignmentId} 와 안 겹치는지.
 * 없는 번호로 부름 → 권한을 통과하면 서비스의 404, 막히면 403 (DB 는 바뀌지 않음)
 */
class AssignmentDecisionSecurityTest extends Ver18SpringTest {

	private static final String MISSING = "/999999999";

	@Test
	void 화주는_배차_수락_거절_수락_대기_목록을_부를_수_없다_403() throws Exception {
		String company = login("hwaju@test.com");
		assertEquals(403, post("/api/assignments" + MISSING + "/accept", null, company).status());
		assertEquals(403, post("/api/assignments" + MISSING + "/reject", "{\"reason\":\"x\"}", company).status());
		assertEquals(403, get("/api/assignments/pending", company).status());
	}

	@Test
	void 기사는_수락_대기_목록이_열리고_없는_배차의_수락_거절은_404() throws Exception {
		String driver = login("choi@test.com");
		Res pending = get("/api/assignments/pending", driver);
		assertEquals(200, pending.status(), pending.body());
		assertTrue(pending.body().contains("\"data\":["), "목록(배열)이어야 함: " + pending.body());

		Res accept = post("/api/assignments" + MISSING + "/accept", null, driver);
		assertEquals(404, accept.status(), accept.body());
		assertEquals("배차를 찾을 수 없습니다.", field(accept.body(), "message"));
		Res reject = post("/api/assignments" + MISSING + "/reject", "{\"reason\":\"x\"}", driver);
		assertEquals(404, reject.status(), reject.body());
		assertEquals("배차를 찾을 수 없습니다.", field(reject.body(), "message"));
	}

	@Test
	void 화주는_기사_배차_취소를_부를_수_없다_403_기사는_서비스까지_404() throws Exception {
		String company = login("hwaju@test.com");
		assertEquals(403, post("/api/assignments" + MISSING + "/cancel", "{\"reason\":\"x\"}", company).status());

		String driver = login("choi@test.com");
		Res cancel = post("/api/assignments" + MISSING + "/cancel", "{\"reason\":\"x\"}", driver);
		assertEquals(404, cancel.status(), cancel.body());
		assertEquals("배차를 찾을 수 없습니다.", field(cancel.body(), "message"));
	}

	@Test
	void 예전_바로_수락_경로는_없어져서_기사에게_403() throws Exception {
		String driver = login("choi@test.com");
		assertEquals(403, post("/api/requests" + MISSING + "/accept", null, driver).status());
	}
}
