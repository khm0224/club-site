package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

/**
 * 3차 C1 ① 신고 접수 (01_추가기능 C1, 02_보안 SD4):
 * 당사자만(아니면 404) · 상대는 서버가 정함 · 같은 운송 1번 · 글 10~1,000자 · 수락 뒤 ~ 끝난 뒤 7일 · 내 신고만 보임.
 */
class ReportIntakeTest extends ReportTestBase {

	private static final String TEXT = "약속한 시간에 오지 않았고 전화도 받지 않았어요";

	@Test
	void 화주가_신고하면_접수되고_신고당할_상대는_서버가_정한다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		Flow f = accepted(shipper, driver, "CARGO");

		// 화면이 엉뚱한 사람(kim)을 상대로 보내도 무시하고, 그 배차의 기사(choi)로 저장
		long kim = userId("kim@test.com");
		Res r = post("/api/reports", report(f.assignmentId(), "NO_SHOW", TEXT, "\"reportedUserId\":" + kim), shipper);
		assertEquals(201, r.status(), r.body());
		assertEquals("RECEIVED", field(r.body(), "status"));
		assertEquals("접수", field(r.body(), "statusLabel"));
		assertEquals("최직영", field(r.body(), "reportedName"));
		assertEquals("약속한 곳에 오지 않음 · 연락 안 됨", field(r.body(), "reasonLabel"));
		assertFalse(r.body().contains("adminMemo"), "관리자 메모는 내려 주지 않음");

		String reportId = field(r.body(), "reportId");
		assertEquals(userId("choi@test.com"), jdbc.queryForObject("select reported_user_id from reports where report_id = ?", Long.class, Long.parseLong(reportId)));
		assertEquals(userId("hwaju@test.com"), jdbc.queryForObject("select reporter_user_id from reports where report_id = ?", Long.class, Long.parseLong(reportId)));

		// 신고한 사람에게만 "접수됐어요" 알림. 신고당한 사람은 처리 전에 알지 못함
		assertEquals(1, notifications("hwaju@test.com", "신고가 접수됐어요"));
		assertEquals(0, notifications("choi@test.com", "신고가 접수됐어요"));

		// 내가 낸 신고만 보임. 신고당한 기사의 목록에는 없음
		Res mine = get("/api/reports/me", shipper);
		assertEquals(200, mine.status(), mine.body());
		assertEquals(1, count(mine.body(), "\"reportId\":"));
		assertEquals(0, count(get("/api/reports/me", driver).body(), "\"reportId\":"), "신고당한 사람은 신고를 볼 수 없음");
		finish(f);
	}

	@Test
	void 기사도_화주를_신고하고_양쪽이_각각_한_번씩만_낼_수_있다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		Flow f = accepted(shipper, driver, "CARGO");

		Res fromDriver = post("/api/reports", report(f.assignmentId(), "PAYMENT", "운임이 약속한 금액과 달라요 확인해 주세요", null), driver);
		assertEquals(201, fromDriver.status(), fromDriver.body());
		assertEquals("이화주", field(fromDriver.body(), "reportedName"));

		// 같은 사람이 같은 운송을 또 → 409, 반대편은 따로 한 번
		Res again = post("/api/reports", report(f.assignmentId(), "ABUSE", "한 번 더 신고합니다 두 번째예요", null), driver);
		assertEquals(409, again.status(), again.body());
		assertEquals("이 운송은 이미 신고했습니다.", field(again.body(), "message"));
		assertEquals(201, post("/api/reports", report(f.assignmentId(), "NO_SHOW", TEXT, null), shipper).status());
		assertEquals(409, post("/api/reports", report(f.assignmentId(), "OTHER", "화주도 한 번 더 신고합니다", null), shipper).status());

		// 서로 자기가 낸 것만 봄
		assertEquals(1, count(get("/api/reports/me", driver).body(), "\"reportId\":"));
		assertEquals(1, count(get("/api/reports/me", shipper).body(), "\"reportId\":"));
		assertEquals(2, jdbc.queryForObject("select count(*) from reports", Integer.class));
		finish(f);
	}

	@Test
	void 당사자가_아니면_404_화주_기사가_아니면_403_로그인이_없으면_401() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		Flow f = accepted(shipper, driver, "CARGO");
		String body = report(f.assignmentId(), "NO_SHOW", TEXT, null);

		// 같은 운송이 아닌 다른 기사 · 다른 화주: 그 운송이 있는지도 알리지 않음 (없는 번호와 같은 404)
		Res otherDriver = post("/api/reports", body, login("kim@test.com"));
		assertEquals(404, otherDriver.status(), otherDriver.body());
		assertEquals("신고할 운송을 찾을 수 없습니다.", field(otherDriver.body(), "message"));
		assertEquals(404, post("/api/reports", body, login("park@test.com")).status());
		assertEquals(404, post("/api/reports", report("999999999", "NO_SHOW", TEXT, null), shipper).status());

		// 관리자 · 로그인 없음
		assertEquals(403, post("/api/reports", body, login("admin@test.com")).status());
		assertEquals(401, post("/api/reports", body, null).status());
		assertEquals(0, jdbc.queryForObject("select count(*) from reports", Integer.class));
		finish(f);
	}

	@Test
	void 글은_공백을_뺀_10자에서_1000자까지이고_사유와_운송은_꼭_있어야_한다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		Flow f = accepted(shipper, driver, "CARGO");
		String a = f.assignmentId();
		String lengthMessage = "신고 내용은 10자 이상 1,000자 이하로 적어 주세요.";

		Res shortText = post("/api/reports", report(a, "NO_SHOW", "짧은 글", null), shipper);
		assertEquals(400, shortText.status(), shortText.body());
		assertEquals(lengthMessage, field(shortText.body(), "message"));
		assertEquals(400, post("/api/reports", report(a, "NO_SHOW", "          ", null), shipper).status()); // 공백만
		assertEquals(400, post("/api/reports", report(a, "NO_SHOW", "가".repeat(1001), null), shipper).status());

		assertEquals(400, post("/api/reports", "{\"shipmentAssignmentId\":" + a + ",\"description\":\"" + TEXT + "\"}", shipper).status()); // 사유 없음
		assertEquals(400, post("/api/reports", report(a, "SPAM", TEXT, null), shipper).status()); // 없는 사유
		assertEquals(400, post("/api/reports", "{\"reasonCode\":\"NO_SHOW\",\"description\":\"" + TEXT + "\"}", shipper).status()); // 운송 없음
		assertEquals(400, post("/api/reports", "{\"shipmentAssignmentId\":" + a + ",\"reasonCode\":\"NO_SHOW\"}", shipper).status()); // 글 없음
		assertEquals(0, jdbc.queryForObject("select count(*) from reports", Integer.class));

		// 경계: 앞뒤 공백을 빼고 딱 10자, 딱 1,000자는 통과
		assertEquals(201, post("/api/reports", report(a, "OTHER", "  1234567890  ", null), shipper).status());
		assertEquals("1234567890", jdbc.queryForObject("select description from reports", String.class), "저장은 공백을 뺀 글");
		assertEquals(201, post("/api/reports", report(a, "OTHER", "나".repeat(1000), null), driver).status());
		finish(f);
	}

	@Test
	void 수락_전과_거절된_배차는_신고할_수_없다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		Flow f = selected(shipper, driver, "CARGO"); // PENDING: 기사가 아직 수락 안 함

		Res pending = post("/api/reports", report(f.assignmentId(), "NO_SHOW", TEXT, null), shipper);
		assertEquals(409, pending.status(), pending.body());
		assertEquals("기사가 배차를 수락한 뒤부터 신고할 수 있습니다.", field(pending.body(), "message"));

		// 기사가 거절한 배차도 수락한 적이 없으니 신고할 운송이 아님
		assertEquals(200, post("/api/assignments/" + f.assignmentId() + "/reject", "{\"reason\":\"일정이 안 맞아요\"}", driver).status());
		assertEquals(409, post("/api/reports", report(f.assignmentId(), "NO_SHOW", TEXT, null), shipper).status());
		assertEquals(0, jdbc.queryForObject("select count(*) from reports", Integer.class));
	}

	@Test
	void 수락_뒤_기사가_취소한_배차도_신고할_수_있다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		Flow f = accepted(shipper, driver, "CARGO");
		cancelByDriver(f); // 수락한 뒤 약속을 깸

		Res r = post("/api/reports", report(f.assignmentId(), "NO_SHOW", "수락해 놓고 당일에 취소했어요 연락도 늦었고요", null), shipper);
		assertEquals(201, r.status(), r.body());
		assertEquals("최직영", field(r.body(), "reportedName"));
	}

	@Test
	void 운송이_끝난_뒤_7일까지만_신고할_수_있다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		Flow f = accepted(shipper, driver, "CARGO");
		finish(f); // COMPLETED, ended_at 있음

		endedDaysAgo(f, 8);
		Res late = post("/api/reports", report(f.assignmentId(), "PAYMENT", "정산 금액이 달라서 신고합니다 확인해 주세요", null), driver);
		assertEquals(409, late.status(), late.body());
		assertEquals("신고 기간이 지났습니다. 운송이 끝난 뒤 7일까지 신고할 수 있습니다.", field(late.body(), "message"));
		assertEquals(0, jdbc.queryForObject("select count(*) from reports", Integer.class));

		endedDaysAgo(f, 6);
		Res ok = post("/api/reports", report(f.assignmentId(), "PAYMENT", "정산 금액이 달라서 신고합니다 확인해 주세요", null), driver);
		assertEquals(201, ok.status(), ok.body());
		assertTrue(jdbc.queryForObject("select count(*) from reports", Integer.class) == 1);
	}
}
