package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

/**
 * 3차 C1: 신고 없이 관리자가 회원에게 바로 제재 (POST /api/admin/sanctions, 이메일로 찾음, report_id NULL).
 * 규칙은 신고 제재와 같음: 일시 정지 1~90일 필수 · 경고는 기간 없음 · 영구 정지는 진행 중인 운송이 없을 때만 · 관리자는 제재 못 함 ·
 * 실행 직전에 DB 에서 관리자 표시를 다시 확인. 받은 사람에게 알림, 신고한 사람이 없으니 그쪽 알림은 없음.
 */
class ReportDirectSanctionTest extends ReportTestBase {

	private static final String REASON = "운영 규칙을 어겨 바로 제재합니다";
	private static final String URL = "/api/admin/sanctions";

	private static String body(String email, String type, Integer days) {
		return "{\"email\":\"" + email + "\",\"sanctionType\":\"" + type + "\",\"reason\":\"" + REASON + "\""
				+ (days == null ? "" : ",\"days\":" + days) + "}";
	}

	@Test
	void 신고_없이_경고를_주면_기록과_알림이_남고_신고번호는_비어_있다() throws Exception {
		String admin = login("admin@test.com");
		String driver = login("choi@test.com");

		Res r = post(URL, body("choi@test.com", "WARNING", null), admin);
		assertEquals(200, r.status(), r.body());
		assertEquals("WARNING", field(r.body(), "sanctionType"));
		assertEquals("null", field(r.body(), "reportId"));
		assertEquals(1, notifications("choi@test.com", "경고를 받았어요"));
		assertEquals(0, jdbc.queryForObject("select count(*) from reports", Integer.class), "신고는 만들어지지 않음");
		assertEquals(1, jdbc.queryForObject("select count(*) from user_sanctions where report_id is null", Integer.class));

		// 당사자는 내 제재에서 사유를 봄, 이용에는 영향 없음
		Res mine = get("/api/sanctions/me", driver);
		assertEquals(200, mine.status());
		assertTrue(mine.body().contains(REASON), mine.body());
		assertEquals(200, get("/api/requests/open", driver).status());
	}

	@Test
	void 일시_정지는_기간이_필수이고_받은_사람은_새_일이_막힌다() throws Exception {
		String admin = login("admin@test.com");
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		String id = newRequest(shipper, "CARGO");

		assertEquals(400, post(URL, body("choi@test.com", "SUSPENSION", null), admin).status());
		assertEquals(400, post(URL, body("choi@test.com", "SUSPENSION", 91), admin).status());
		assertEquals(400, post(URL, body("choi@test.com", "WARNING", 7), admin).status());

		Res ok = post(URL, body("CHOI@test.com", "SUSPENSION", 7), admin); // 이메일 대소문자는 구분하지 않음
		assertEquals(200, ok.status(), ok.body());
		assertEquals("true", field(ok.body(), "active"));
		assertEquals(1, notifications("choi@test.com", "일시 정지됐어요"));

		Res apply = post("/api/requests/" + id + "/applications", "{}", driver);
		assertEquals(403, apply.status(), apply.body());
		assertTrue(apply.body().contains("일시 정지 중"), apply.body());

		// 관리자 제재 목록에 신고 번호 없이 올라오고 취소할 수 있음
		Res list = get(URL + "?activeOnly=true", admin);
		assertTrue(list.body().contains("\"reportId\":null"), list.body());
		String sanctionId = field(ok.body(), "sanctionId");
		assertEquals(200, post(URL + "/" + sanctionId + "/revoke", "{\"reason\":\"테스트\"}", admin).status());
		assertEquals(201, post("/api/requests/" + id + "/applications", "{}", driver).status());
		cancelRequest(shipper, id); // 지원한 요청 정리 (지원서는 함께 닫힘)
	}

	@Test
	void 영구_정지는_진행_중인_운송이_있으면_409이고_관리자_자신과_없는_회원은_거절한다() throws Exception {
		String admin = login("admin@test.com");
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		Flow f = accepted(shipper, driver, "CARGO");

		Res ban = post(URL, body("choi@test.com", "BAN", null), admin);
		assertEquals(409, ban.status(), ban.body());
		assertEquals(0, jdbc.queryForObject("select count(*) from user_sanctions", Integer.class), "거절되면 줄이 안 생김");
		assertEquals(200, get("/api/users/me", driver).status(), "정지되지 않아 계속 로그인 상태");

		assertEquals(400, post(URL, body("admin@test.com", "WARNING", null), admin).status(), "관리자는 제재할 수 없음");
		assertEquals(404, post(URL, body("nobody@test.com", "WARNING", null), admin).status());
		finish(f);
	}

	@Test
	void 관리자가_아니면_못_하고_빈_칸은_400이다() throws Exception {
		String admin = login("admin@test.com");
		assertEquals(403, post(URL, body("choi@test.com", "WARNING", null), login("hwaju@test.com")).status());
		assertEquals(403, post(URL, body("choi@test.com", "WARNING", null), login("choi@test.com")).status());
		assertEquals(401, post(URL, body("choi@test.com", "WARNING", null), null).status());
		assertEquals(400, post(URL, "{\"email\":\"\",\"sanctionType\":\"WARNING\",\"reason\":\"" + REASON + "\"}", admin).status());
		assertEquals(400, post(URL, "{\"email\":\"choi@test.com\",\"reason\":\"" + REASON + "\"}", admin).status());
		assertEquals(400, post(URL, "{\"email\":\"choi@test.com\",\"sanctionType\":\"WARNING\",\"reason\":\" \"}", admin).status());
		assertEquals(0, jdbc.queryForObject("select count(*) from user_sanctions", Integer.class));
	}

	@Test
	void 관리자_표시를_내린_뒤에는_옛_토큰으로_제재할_수_없다() throws Exception {
		String admin = login("admin@test.com");
		jdbc.update("update users set is_platform_admin = false where email = 'admin@test.com'");
		try {
			Res r = post(URL, body("choi@test.com", "WARNING", null), admin);
			assertEquals(403, r.status(), r.body());
			assertEquals(0, jdbc.queryForObject("select count(*) from user_sanctions", Integer.class));
		} finally {
			jdbc.update("update users set is_platform_admin = true where email = 'admin@test.com'");
		}
	}
}
