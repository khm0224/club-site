package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;

import org.junit.jupiter.api.Test;

/**
 * 3차 C1 ⑤ 이의 제기 (01_추가기능 C1 ⑦, C2): 당사자가 제재 1건에 한 번 글로 이의 → 관리자가 유지 또는 취소 + 답글.
 * 남의 제재는 404 · 취소된 제재는 못 냄 · 관리자 목록에서 답하지 않은 것만 보기 · 답은 한 번 ·
 * 알림은 "이의 제기 결과" 한 건 (취소로 답해도 취소 알림이 따로 가지 않음) · 취소로 답하면 다시 새 일을 할 수 있음.
 */
class ReportAppealTest extends ReportTestBase {

	private static final String REASON = "약속을 어기고 연락이 안 돼 일시 정지합니다";
	private static final String APPEAL = "그날은 차량 고장으로 연락이 늦었어요 증빙도 드릴 수 있어요";
	private static final String REPLY = "증빙을 확인했어요 사정을 고려해 취소합니다";

	private static String appealBody() {
		return "{\"text\":\"" + APPEAL + "\"}";
	}

	private String notice(String email, String title) {
		return jdbc.queryForObject("select n.body from notifications n join users u on u.user_id = n.user_id where u.email = ? and n.title = ?",
				String.class, email, title);
	}

	@Test
	void 당사자가_제재_1건에_한_번_이의를_내고_글_규칙과_당사자_확인이_지켜진다() throws Exception {
		String driver = login("choi@test.com");
		String shipper = login("hwaju@test.com");
		String admin = login("admin@test.com");
		long id = suspend("choi@test.com", 60, 7 * 24 * 60, REASON);
		String url = "/api/sanctions/" + id + "/appeal";

		Res before = get("/api/sanctions/me", driver);
		assertEquals("true", field(before.body(), "canAppeal"));
		assertNull(jdbc.queryForObject("select appeal_text from user_sanctions where sanction_id = ?", String.class, id));

		// 글: 앞뒤 공백을 뺀 10~1,000자
		assertEquals(400, post(url, "{\"text\":\"짧아요\"}", driver).status());
		assertEquals(400, post(url, "{\"text\":\"          \"}", driver).status());
		assertEquals(400, post(url, "{}", driver).status());
		assertEquals(400, post(url, "{\"text\":\"" + "가".repeat(1001) + "\"}", driver).status());

		// 남의 제재 · 없는 번호는 404 (있는지도 알리지 않음), 관리자 · 로그인 없음은 못 씀
		assertEquals(404, post(url, appealBody(), login("kim@test.com")).status());
		assertEquals(404, post(url, appealBody(), shipper).status());
		assertEquals(404, post("/api/sanctions/999999999/appeal", appealBody(), driver).status());
		assertEquals(403, post(url, appealBody(), admin).status());
		assertEquals(401, post(url, appealBody(), null).status());

		// 정지 중이어도 낼 수 있음 (새 일만 막히므로). 낸 뒤에는 canAppeal=false, 글과 시각이 보임
		Res ok = post(url, appealBody(), driver);
		assertEquals(200, ok.status(), ok.body());
		assertEquals("false", field(ok.body(), "canAppeal"));
		assertTrue(ok.body().contains(APPEAL), ok.body());
		assertNotNull(jdbc.queryForObject("select appealed_at from user_sanctions where sanction_id = ?", Timestamp.class, id));

		// 제재 1건에 한 번뿐
		Res again = post(url, appealBody(), driver);
		assertEquals(409, again.status(), again.body());
		assertTrue(field(again.body(), "message").contains("한 번만"), again.body());

		// 취소된 제재에는 못 냄
		long revoked = suspend("choi@test.com", 60, 24 * 60, REASON);
		jdbc.update("update user_sanctions set revoked_at = localtimestamp, revoked_by_user_id = ? where sanction_id = ?", userId("admin@test.com"), revoked);
		assertEquals("false", jdbc.queryForObject("select (appeal_text is not null)::text from user_sanctions where sanction_id = ?", String.class, revoked));
		Res onRevoked = post("/api/sanctions/" + revoked + "/appeal", appealBody(), driver);
		assertEquals(409, onRevoked.status(), onRevoked.body());
		assertEquals("이미 취소된 제재입니다.", field(onRevoked.body(), "message"));
	}

	@Test
	void 관리자는_답하지_않은_이의_제기만_보고_유지로_답하면_제재는_그대로이고_알림이_간다() throws Exception {
		String driver = login("choi@test.com");
		String shipper = login("hwaju@test.com");
		String admin = login("admin@test.com");
		long id = suspend("choi@test.com", 60, 7 * 24 * 60, REASON);
		long noAppeal = suspend("choi@test.com", 60, 24 * 60, REASON); // 이의 제기가 없는 제재
		assertEquals(200, post("/api/sanctions/" + id + "/appeal", appealBody(), driver).status());
		String url = "/api/admin/sanctions/" + id + "/appeal-reply";
		String uphold = "{\"decision\":\"UPHOLD\",\"reply\":\"검토했지만 사실이 확인되어 유지합니다\"}";

		// 목록: 답하지 않은 이의 제기만 (글이 보임), 전체 목록은 2건
		Res pending = get("/api/admin/sanctions?appealPending=true", admin);
		assertEquals(1, count(pending.body(), "\"sanctionId\":"), pending.body());
		assertTrue(pending.body().contains(APPEAL), pending.body());
		assertEquals(2, count(get("/api/admin/sanctions", admin).body(), "\"sanctionId\":"));

		// 답 규칙: 관리자만 · 결정 · 답글 필수 · 이의 제기가 있어야 함
		assertEquals(403, post(url, uphold, shipper).status());
		assertEquals(403, post(url, uphold, driver).status());
		assertEquals(400, post(url, "{\"reply\":\"답글\"}", admin).status());
		assertEquals(400, post(url, "{\"decision\":\"UPHOLD\",\"reply\":\"   \"}", admin).status());
		assertEquals(400, post(url, "{\"decision\":\"MAYBE\",\"reply\":\"답글입니다\"}", admin).status());
		Res none = post("/api/admin/sanctions/" + noAppeal + "/appeal-reply", uphold, admin);
		assertEquals(409, none.status(), none.body());
		assertEquals("이의 제기가 없는 제재입니다.", field(none.body(), "message"));
		assertEquals(404, post("/api/admin/sanctions/999999999/appeal-reply", uphold, admin).status());

		// 유지: 제재는 그대로(취소 안 됨), 답글이 남음
		Res r = post(url, uphold, admin);
		assertEquals(200, r.status(), r.body());
		assertNull(jdbc.queryForObject("select revoked_at from user_sanctions where sanction_id = ?", Timestamp.class, id));
		assertEquals("검토했지만 사실이 확인되어 유지합니다", jdbc.queryForObject("select appeal_reply from user_sanctions where sanction_id = ?", String.class, id));
		assertNotNull(jdbc.queryForObject("select appeal_replied_at from user_sanctions where sanction_id = ?", Timestamp.class, id));

		// 알림은 한 건: 결과 + 답글. 취소 알림은 없음
		assertEquals(1, notifications("choi@test.com", "이의 제기 결과가 도착했어요"));
		String body = notice("choi@test.com", "이의 제기 결과가 도착했어요");
		assertTrue(body.contains("그대로 유지") && body.contains("검토했지만 사실이 확인되어 유지합니다"), body);
		assertEquals(0, notifications("choi@test.com", "제재가 취소됐어요"));

		// 당사자 화면: 답글이 보이고 정지는 계속 효력 중, 더는 이의 제기를 낼 수 없음
		Res me = get("/api/sanctions/me", driver);
		assertTrue(me.body().contains("검토했지만 사실이 확인되어 유지합니다"), me.body());
		assertEquals(0, count(get("/api/admin/sanctions?appealPending=true", admin).body(), "\"sanctionId\":"), "답한 것은 목록에서 빠짐");

		// 답은 한 번뿐
		Res twice = post(url, uphold, admin);
		assertEquals(409, twice.status(), twice.body());
		assertEquals("이미 답한 이의 제기입니다.", field(twice.body(), "message"));
	}

	@Test
	void 취소로_답하면_제재가_취소되고_취소_사유로_답글이_남으며_다시_새_일을_할_수_있다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		String admin = login("admin@test.com");
		String open = newRequest(shipper, "CARGO");
		long id = suspend("choi@test.com", 60, 7 * 24 * 60, REASON);
		assertEquals(200, post("/api/sanctions/" + id + "/appeal", appealBody(), driver).status());
		assertEquals(403, post("/api/requests/" + open + "/applications", "{}", driver).status(), "정지 중에는 지원이 막힘");

		Res r = post("/api/admin/sanctions/" + id + "/appeal-reply", "{\"decision\":\"REVOKE\",\"reply\":\"" + REPLY + "\"}", admin);
		assertEquals(200, r.status(), r.body());
		assertEquals("false", field(r.body(), "active"));

		// 기록: 취소한 관리자 · 시각 · 사유(답글을 따라 남음), 줄은 지워지지 않음
		assertNotNull(jdbc.queryForObject("select revoked_at from user_sanctions where sanction_id = ?", Timestamp.class, id));
		assertEquals(userId("admin@test.com"), jdbc.queryForObject("select revoked_by_user_id from user_sanctions where sanction_id = ?", Long.class, id));
		assertEquals("이의 제기 수용: " + REPLY, jdbc.queryForObject("select revoke_reason from user_sanctions where sanction_id = ?", String.class, id));
		assertEquals(1, jdbc.queryForObject("select count(*) from user_sanctions", Integer.class));

		// 알림은 "이의 제기 결과" 한 건만 (취소 알림이 따로 가지 않음)
		assertEquals(1, notifications("choi@test.com", "이의 제기 결과가 도착했어요"));
		assertTrue(notice("choi@test.com", "이의 제기 결과가 도착했어요").contains("받아들여져"), "결과 문구");
		assertEquals(0, notifications("choi@test.com", "제재가 취소됐어요"));

		// 풀렸으니 다시 새 일을 할 수 있음
		Res apply = post("/api/requests/" + open + "/applications", "{}", driver);
		assertEquals(201, apply.status(), apply.body());
		assertEquals(200, post("/api/applications/" + field(apply.body(), "shipmentApplicationId") + "/withdraw", null, driver).status());
		cancelRequest(shipper, open);
	}
}
