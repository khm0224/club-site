package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

/**
 * 3차 C1 ② 관리자 신고 처리 (01_추가기능 C1 ④ · ⑨, 02_보안 SD3 ③ · SD5):
 * 관리자만 목록 · 상세 · 오래된 것부터 · 상태별 / 검토 시작 / 기각(사유 필수) / 경고(제재 기록 + 처리함) /
 * 한 번만 처리 / 알림은 신고한 사람 · 제재 받은 사람에게만 / 관리자 표시를 내리면 옛 토큰으로 처리 불가.
 */
class ReportAdminTest extends ReportTestBase {

	private static final String TEXT = "약속한 시간에 오지 않았고 전화도 받지 않았어요";

	/** 화주(이화주)가 기사(최직영)를 신고 → 신고 번호 */
	private String fileReport(Flow f) throws Exception {
		Res r = post("/api/reports", report(f.assignmentId(), "NO_SHOW", TEXT, null), f.shipper());
		assertEquals(201, r.status(), r.body());
		return field(r.body(), "reportId");
	}

	private String body(String email, String title) {
		return jdbc.queryForObject("select n.body from notifications n join users u on u.user_id = n.user_id where u.email = ? and n.title = ?",
				String.class, email, title);
	}

	@Test
	void 관리자만_목록과_상세를_보고_목록은_오래된_것부터_상태별로_거른다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		String admin = login("admin@test.com");
		Flow f = accepted(shipper, driver, "CARGO");
		String r1 = fileReport(f);
		Res second = post("/api/reports", report(f.assignmentId(), "PAYMENT", "운임이 약속과 달라요 확인해 주세요", null), driver);
		String r2 = field(second.body(), "reportId");
		finish(f);

		// 일반 회원 · 로그인 없음은 못 봄
		assertEquals(403, get("/api/admin/reports", shipper).status());
		assertEquals(403, get("/api/admin/reports", driver).status());
		assertEquals(403, get("/api/admin/reports/" + r1, shipper).status());
		assertEquals(401, get("/api/admin/reports", null).status());

		// 목록: 오래된 것부터, 신고한 사람 · 신고당한 사람 · 운송 제목이 한 줄에
		Res list = get("/api/admin/reports", admin);
		assertEquals(200, list.status(), list.body());
		assertEquals(2, count(list.body(), "\"reportId\":"));
		assertTrue(list.body().indexOf("\"reportId\":" + r1) < list.body().indexOf("\"reportId\":" + r2), "오래된 것부터");
		assertTrue(list.body().contains("\"reporterName\":\"이화주\""), list.body());
		assertTrue(list.body().contains("\"reportedName\":\"최직영\""), list.body());
		assertTrue(list.body().contains("[C1] 신고 테스트"), list.body());

		// 상태별 · 쪽 나누기 · 잘못된 상태
		assertEquals(2, count(get("/api/admin/reports?status=RECEIVED", admin).body(), "\"reportId\":"));
		assertEquals(2, count(get("/api/admin/reports?status=RECEIVED,IN_REVIEW", admin).body(), "\"reportId\":"));
		assertEquals(0, count(get("/api/admin/reports?status=DISMISSED", admin).body(), "\"reportId\":"));
		assertEquals(400, get("/api/admin/reports?status=BOGUS", admin).status());
		Res paged = get("/api/admin/reports?size=1", admin);
		assertEquals(1, count(paged.body(), "\"reportId\":"));
		assertEquals("2", field(paged.body(), "totalElements"));
		assertEquals("true", field(paged.body(), "hasNext"));

		// 상세: 신고 글 · 양쪽의 기록 · 운송 기록(지점 순서)
		Res detail = get("/api/admin/reports/" + r1, admin);
		assertEquals(200, detail.status(), detail.body());
		String d = detail.body();
		assertTrue(d.contains(TEXT), "신고 글은 관리자가 봄");
		assertTrue(d.contains("\"userType\":\"COMPANY\"") && d.contains("\"userType\":\"DRIVER\""), d);
		assertTrue(d.contains("\"reportsFiled\":1"), "이화주가 낸 신고 1건: " + d);
		assertTrue(d.contains("\"reportsReceived\":1"), "최직영이 받은 신고 1건: " + d);
		assertTrue(d.contains("\"sanctionsReceived\":0"), d);
		assertTrue(d.contains("\"statusLabel\":\"완료\""), "배차는 완료: " + d);
		assertTrue(d.contains("\"receiverName\":\"최하차\""), "하차 인수자 이름: " + d);
		assertTrue(d.indexOf("최초 상차지") < d.indexOf("최종 하차지"), "지점 순서: " + d);
		assertEquals(404, get("/api/admin/reports/999999999", admin).status());
	}

	@Test
	void 검토_시작은_접수에서만_되고_처리자는_아직_안_남는다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		String admin = login("admin@test.com");
		Flow f = accepted(shipper, driver, "CARGO");
		String id = fileReport(f);

		assertEquals(403, post("/api/admin/reports/" + id + "/review", null, shipper).status());
		Res r = post("/api/admin/reports/" + id + "/review", null, admin);
		assertEquals(200, r.status(), r.body());
		assertEquals("IN_REVIEW", field(r.body(), "status"));
		assertEquals("검토 중", field(r.body(), "statusLabel"));
		assertTrue(r.body().contains("\"handledAt\":null"), "처리 전이라 처리 시각 없음: " + r.body());
		assertEquals(409, post("/api/admin/reports/" + id + "/review", null, admin).status());
		assertEquals(404, post("/api/admin/reports/999999999/review", null, admin).status());

		assertEquals(1, count(get("/api/admin/reports?status=IN_REVIEW", admin).body(), "\"reportId\":"));
		assertEquals(0, count(get("/api/admin/reports?status=RECEIVED", admin).body(), "\"reportId\":"));
		// 검토 중에도 기각 · 제재할 수 있음
		assertEquals(200, post("/api/admin/reports/" + id + "/dismiss", "{\"memo\":\"검토 결과 사실이 아님\"}", admin).status());
		finish(f);
	}

	@Test
	void 기각하면_사유와_처리자가_남고_신고한_사람에게만_알림이_가며_두_번_처리할_수_없다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		String admin = login("admin@test.com");
		Flow f = accepted(shipper, driver, "CARGO");
		String id = fileReport(f);
		String url = "/api/admin/reports/" + id;

		// 사유 필수
		assertEquals(400, post(url + "/dismiss", "{}", admin).status());
		assertEquals(400, post(url + "/dismiss", "{\"memo\":\"   \"}", admin).status());
		assertEquals(403, post(url + "/dismiss", "{\"memo\":\"기각\"}", driver).status());

		Res r = post(url + "/dismiss", "{\"memo\":\"증거가 부족해 기각합니다\"}", admin);
		assertEquals(200, r.status(), r.body());
		assertEquals("DISMISSED", field(r.body(), "status"));
		assertEquals("관리자", field(r.body(), "handledByName"));
		assertNotNull(jdbc.queryForObject("select handled_at from reports where report_id = ?", java.sql.Timestamp.class, Long.parseLong(id)));
		assertEquals(userId("admin@test.com"), jdbc.queryForObject("select handled_by_user_id from reports where report_id = ?", Long.class, Long.parseLong(id)));
		assertEquals("증거가 부족해 기각합니다", jdbc.queryForObject("select admin_memo from reports where report_id = ?", String.class, Long.parseLong(id)));

		// 한 번만: 이미 처리한 신고는 다시 기각 · 제재 · 검토할 수 없음
		assertEquals(409, post(url + "/dismiss", "{\"memo\":\"다시\"}", admin).status());
		assertEquals(409, post(url + "/sanction", "{\"sanctionType\":\"WARNING\",\"reason\":\"경고합니다 사유예요\"}", admin).status());
		assertEquals(409, post(url + "/review", null, admin).status());
		assertEquals(0, jdbc.queryForObject("select count(*) from user_sanctions", Integer.class));

		// 알림: 신고한 사람만 "검토가 끝났어요". 신고당한 사람은 접수 · 기각 모두 모름
		assertEquals(1, notifications("hwaju@test.com", "신고 검토가 끝났어요"));
		assertEquals(0, notifications("choi@test.com", "신고 검토가 끝났어요"));
		assertEquals(0, notifications("choi@test.com", "신고가 접수됐어요"));
		assertTrue(body("hwaju@test.com", "신고 검토가 끝났어요").contains("조치하지 않았어요"));

		// 신고한 사람의 내 신고 목록에는 상태만 (기각 사유 · 관리자 메모는 안 보임)
		Res mine = get("/api/reports/me", shipper);
		assertEquals("기각", field(mine.body(), "statusLabel"));
		assertFalse(mine.body().contains("증거가 부족해"), mine.body());
		assertFalse(mine.body().contains("adminMemo"), mine.body());

		// 거짓 신고 판단용: 이 사람이 낸 신고 중 기각 1건
		assertTrue(get(url, admin).body().contains("\"reportsDismissed\":1"));
		finish(f);
	}

	@Test
	void 경고를_주면_제재_기록과_알림이_남고_신고는_처리함이_된다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		String admin = login("admin@test.com");
		Flow f = accepted(shipper, driver, "CARGO");
		String id = fileReport(f);
		String url = "/api/admin/reports/" + id + "/sanction";

		// 잘못된 요청은 아무것도 안 남김
		assertEquals(403, post(url, "{\"sanctionType\":\"WARNING\",\"reason\":\"경고합니다 사유예요\"}", shipper).status());
		assertEquals(400, post(url, "{\"reason\":\"경고합니다 사유예요\"}", admin).status()); // 종류 없음
		assertEquals(400, post(url, "{\"sanctionType\":\"WARNING\",\"reason\":\"  \"}", admin).status()); // 사유 없음
		assertEquals(400, post(url, "{\"sanctionType\":\"KICK\",\"reason\":\"경고합니다 사유예요\"}", admin).status()); // 없는 종류
		// 일시 정지는 기간(days)이 있어야 하고(ReportSuspensionTest), 영구 정지는 진행 중인 운송이 없을 때만(ReportBanTest) — 최직영은 시드 배차가 남아 있어 409
		Res suspension = post(url, "{\"sanctionType\":\"SUSPENSION\",\"reason\":\"정지합니다 사유예요\"}", admin);
		assertEquals(400, suspension.status(), suspension.body());
		assertTrue(field(suspension.body(), "message").contains("정지 기간"), suspension.body());
		Res ban = post(url, "{\"sanctionType\":\"BAN\",\"reason\":\"정지합니다 사유예요\"}", admin);
		assertEquals(409, ban.status(), ban.body());
		assertTrue(field(ban.body(), "message").contains("진행 중인 운송"), ban.body());
		assertEquals(0, jdbc.queryForObject("select count(*) from user_sanctions", Integer.class));
		assertEquals("RECEIVED", jdbc.queryForObject("select status from reports where report_id = ?", String.class, Long.parseLong(id)));

		Res r = post(url, "{\"sanctionType\":\"WARNING\",\"reason\":\"약속한 시간에 나타나지 않아 경고합니다\",\"memo\":\"1회차\"}", admin);
		assertEquals(200, r.status(), r.body());
		assertEquals("ACTION_TAKEN", field(r.body(), "status"));
		assertEquals("처리함", field(r.body(), "statusLabel"));
		assertEquals("1회차", field(r.body(), "adminMemo"));
		assertTrue(r.body().contains("\"sanctionsReceived\":1"), "최직영이 받은 제재 1건: " + r.body());

		// 제재 기록: 대상 · 근거 신고 · 종류 · 끝나는 시각 없음 · 제재한 관리자
		var row = jdbc.queryForMap("select user_id, report_id, sanction_type, reason, ends_at, created_by_user_id, revoked_at from user_sanctions");
		assertEquals(userId("choi@test.com"), ((Number) row.get("user_id")).longValue());
		assertEquals(Long.parseLong(id), ((Number) row.get("report_id")).longValue());
		assertEquals("WARNING", row.get("sanction_type"));
		assertEquals(null, row.get("ends_at"));
		assertEquals(null, row.get("revoked_at"));
		assertEquals(userId("admin@test.com"), ((Number) row.get("created_by_user_id")).longValue());

		// 제재 받은 사람: 종류 · 사유만. 신고한 사람 이름 · 신고 글은 없음
		assertEquals(1, notifications("choi@test.com", "경고를 받았어요"));
		String warned = body("choi@test.com", "경고를 받았어요");
		assertTrue(warned.contains("약속한 시간에 나타나지 않아 경고합니다"), warned);
		assertFalse(warned.contains("이화주") || warned.contains(TEXT), "신고자 · 신고 글 노출 금지: " + warned);
		// 신고한 사람: 검토가 끝났다는 것만. 상대가 받은 제재 내용은 안 알림
		assertEquals(1, notifications("hwaju@test.com", "신고 검토가 끝났어요"));
		String reporterBody = body("hwaju@test.com", "신고 검토가 끝났어요");
		assertFalse(reporterBody.contains("경고") || reporterBody.contains("약속한 시간에 나타나지"), reporterBody);

		// 한 번만 처리
		assertEquals(409, post(url, "{\"sanctionType\":\"WARNING\",\"reason\":\"또 경고합니다 사유예요\"}", admin).status());
		assertEquals(1, jdbc.queryForObject("select count(*) from user_sanctions", Integer.class));
		finish(f);
	}

	@Test
	void 관리자는_제재할_수_없다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		String admin = login("admin@test.com");
		Flow f = accepted(shipper, driver, "CARGO");
		String id = fileReport(f);

		// 신고당한 사람이 관리자인 경우(정상 흐름에서는 없지만 DB 로 만들어 확인)
		jdbc.update("update reports set reported_user_id = ? where report_id = ?", userId("admin@test.com"), Long.parseLong(id));
		Res r = post("/api/admin/reports/" + id + "/sanction", "{\"sanctionType\":\"WARNING\",\"reason\":\"경고합니다 사유예요\"}", admin);
		assertEquals(400, r.status(), r.body());
		assertEquals("관리자는 제재할 수 없습니다.", field(r.body(), "message"));
		assertEquals(0, jdbc.queryForObject("select count(*) from user_sanctions", Integer.class));
		finish(f);
	}

	@Test
	void 관리자_표시를_DB에서_내리면_옛_토큰으로는_신고를_처리할_수_없다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		String admin = login("admin@test.com"); // 관리자일 때 받은 토큰 (2시간 동안 역할이 관리자로 보임)
		Flow f = accepted(shipper, driver, "CARGO");
		String id = fileReport(f);
		String url = "/api/admin/reports/" + id;

		try {
			jdbc.update("update users set is_platform_admin = false where email = 'admin@test.com'");
			Res review = post(url + "/review", null, admin);
			assertEquals(403, review.status(), review.body());
			// 권한은 토큰의 역할이 아니라 DB 역할로 정해져서 URL 규칙(/api/admin/**)에서 먼저 막힘
			assertEquals("권한이 없습니다.", field(review.body(), "message"));
			// 로그아웃되지는 않음 (같은 토큰으로 내 정보는 그대로 조회)
			assertEquals(200, get("/api/users/me", admin).status());
			assertEquals(403, post(url + "/dismiss", "{\"memo\":\"기각합니다\"}", admin).status());
			assertEquals(403, post(url + "/sanction", "{\"sanctionType\":\"WARNING\",\"reason\":\"경고합니다 사유예요\"}", admin).status());
			assertEquals("RECEIVED", jdbc.queryForObject("select status from reports where report_id = ?", String.class, Long.parseLong(id)));
			assertEquals(0, jdbc.queryForObject("select count(*) from user_sanctions", Integer.class));
		} finally {
			jdbc.update("update users set is_platform_admin = true where email = 'admin@test.com'");
		}
		finish(f);
	}
}
