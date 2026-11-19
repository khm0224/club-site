package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.bootcamp.backend.user.service.OpenWorkService;
import com.bootcamp.backend.user.service.OpenWorkService.Blocker;

/**
 * 3차 C1 ④ 영구 정지 (01_추가기능 C1 ⑤ · ⑥, 02_보안 SD3 ①):
 * 진행 중인 운송이 있으면 거절(409) / 없으면 상태 SUSPENDED + 토큰 무효 + 열린 일 정리 / 로그인 · 옛 토큰 막힘 /
 * 취소하면 다시 로그인(옛 토큰은 그대로 무효) / 기간을 정할 수 없음.
 * 성공 경로는 시드 배차가 없는 박화주(개인 화주)로: 본인인증만 임시로 켜 두고 끝나면 되돌림.
 */
class ReportBanTest extends ReportTestBase {

	private static final String TEXT = "욕설을 하고 약속을 지키지 않았어요 확인해 주세요";
	private static final String SAMPLE_REASON = "반복되는 욕설과 약속 위반으로 영구 정지합니다";

	@Autowired
	OpenWorkService openWorkService;

	private String tokenVersion(String email) {
		return jdbc.queryForObject("select token_version::text from users where email = ?", String.class, email);
	}

	private String status(String email) {
		return jdbc.queryForObject("select status from users where email = ?", String.class, email);
	}

	@Test
	void 기사는_진행_중인_운송이_있으면_영구_정지할_수_없다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com"); // 시드에 수락한 배차가 있어 진행 중인 운송이 남아 있음
		String admin = login("admin@test.com");
		Flow f = accepted(shipper, driver, "CARGO");
		String id = field(post("/api/reports", report(f.assignmentId(), "NO_SHOW", TEXT, null), shipper).body(), "reportId");

		Res ban = post("/api/admin/reports/" + id + "/sanction", "{\"sanctionType\":\"BAN\",\"reason\":\"" + SAMPLE_REASON + "\"}", admin);
		assertEquals(409, ban.status(), ban.body());
		assertTrue(field(ban.body(), "message").startsWith("진행 중인 운송이 있어 영구 정지할 수 없습니다."), ban.body());
		// 막고 있는 것의 번호 · 상태를 같이 알려 줌 (관리자가 목록에서 안 보여도 찾을 수 있게)
		assertTrue(field(ban.body(), "message").contains("막고 있는 것: 운송번호 "), ban.body());
		// 아무것도 안 바뀜: 신고는 접수 그대로, 제재 줄 없음, 계정 그대로 (로그인 · 옛 토큰 모두 됨)
		assertEquals("RECEIVED", jdbc.queryForObject("select status from reports where report_id = ?", String.class, Long.parseLong(id)));
		assertEquals(0, jdbc.queryForObject("select count(*) from user_sanctions", Integer.class));
		assertEquals("ACTIVE", status("choi@test.com"));
		assertEquals(200, get("/api/users/me", driver).status());
		finish(f);
	}

	@Test
	void 진행_중인_운송이_없으면_영구_정지가_되고_로그인과_옛_토큰이_막히며_취소하면_다시_로그인한다() throws Exception {
		String driver = login("choi@test.com");
		String admin = login("admin@test.com");
		String parkMail = "park@test.com";
		jdbc.update("update users set phone_verified_at = localtimestamp where email = ?", parkMail); // 개인 화주가 요청을 올릴 수 있게 (끝나면 되돌림)
		try {
			String park = login(parkMail);
			Flow f = accepted(park, driver, "CARGO");
			String id = field(post("/api/reports", report(f.assignmentId(), "ABUSE", TEXT, null), driver).body(), "reportId");
			String url = "/api/admin/reports/" + id + "/sanction";
			String ban = "{\"sanctionType\":\"BAN\",\"reason\":\"" + SAMPLE_REASON + "\"}";

			// 진행 중인 요청이 있으면 화주도 거절
			Res blocked = post(url, ban, admin);
			assertEquals(409, blocked.status(), blocked.body());
			assertTrue(field(blocked.body(), "message").startsWith("진행 중인 운송 요청이 있어 영구 정지할 수 없습니다."), blocked.body());
			assertTrue(field(blocked.body(), "message").contains("막고 있는 것: 운송번호 " + f.shipmentId() + " ("), blocked.body());
			assertEquals("ACTIVE", status(parkMail));

			// 끝난 뒤에는 가능. 기간은 못 정함 · 사유 필수
			finish(f);
			assertEquals(400, post(url, "{\"sanctionType\":\"BAN\",\"reason\":\"" + SAMPLE_REASON + "\",\"days\":7}", admin).status());
			assertEquals(400, post(url, "{\"sanctionType\":\"BAN\",\"reason\":\"  \"}", admin).status());
			String before = tokenVersion(parkMail);

			Res r = post(url, "{\"sanctionType\":\"BAN\",\"reason\":\"" + SAMPLE_REASON + "\",\"memo\":\"3회차\"}", admin);
			assertEquals(200, r.status(), r.body());
			assertEquals("ACTION_TAKEN", field(r.body(), "status"));

			// 기록: 영구 정지는 끝나는 시각이 없음. 계정은 정지 상태 + 토큰 버전이 올라감
			var row = jdbc.queryForMap("select user_id, sanction_type, ends_at, revoked_at from user_sanctions");
			assertEquals(userId(parkMail), ((Number) row.get("user_id")).longValue());
			assertEquals("BAN", row.get("sanction_type"));
			assertNull(row.get("ends_at"));
			assertNull(row.get("revoked_at"));
			assertEquals("SUSPENDED", status(parkMail));
			assertEquals(String.valueOf(Integer.parseInt(before) + 1), tokenVersion(parkMail));

			// 로그인 · 이미 받은 토큰 모두 막힘
			Res login = post("/api/auth/login", "{\"email\":\"" + parkMail + "\",\"password\":\"password123\"}", null);
			assertEquals(403, login.status(), login.body());
			assertEquals("이용할 수 없는 계정입니다.", field(login.body(), "message"));
			assertEquals(401, get("/api/users/me", park).status(), "정지 전에 받은 토큰은 다음 요청부터 401");

			// 알림: 정지된 사람(저장만, 로그인 못 함)에게는 종류 · 사유, 신고한 사람에게는 "검토가 끝났어요"만 (제재 내용 없음)
			assertEquals(1, notifications(parkMail, "영구 정지됐어요"));
			assertEquals(1, notifications("choi@test.com", "신고 검토가 끝났어요"));
			assertFalse(jdbc.queryForObject("select n.body from notifications n join users u on u.user_id = n.user_id where u.email = 'choi@test.com' and n.title = '신고 검토가 끝났어요'", String.class).contains("정지"));

			// 관리자 목록: 지금 효력이 있는 영구 정지
			Res active = get("/api/admin/sanctions?activeOnly=true", admin);
			assertTrue(active.body().contains("\"typeLabel\":\"영구 정지\"") && active.body().contains("\"endsAt\":null"), active.body());
			String sanction = field(active.body(), "sanctionId");

			// 취소하면 다시 로그인 가능. 정지 때 올린 토큰 버전은 그대로라 옛 토큰은 계속 401
			Res revoked = post("/api/admin/sanctions/" + sanction + "/revoke", "{\"reason\":\"오해가 풀려 취소합니다\"}", admin);
			assertEquals(200, revoked.status(), revoked.body());
			assertEquals("ACTIVE", status(parkMail));
			assertEquals(String.valueOf(Integer.parseInt(before) + 1), tokenVersion(parkMail));
			assertEquals(401, get("/api/users/me", park).status(), "옛 토큰은 되살아나지 않음");
			String again = login(parkMail);
			assertEquals(200, get("/api/users/me", again).status());
			assertEquals(1, notifications(parkMail, "제재가 취소됐어요"));
		} finally {
			jdbc.update("update users set phone_verified_at = null, status = 'ACTIVE' where email = ?", parkMail);
		}
	}

	@Test
	void 영구_정지나_탈퇴_때의_정리는_지원서를_철회하고_진행_중인_운송_유무를_본다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		String open = newRequest(shipper, "CARGO");
		String application = field(post("/api/requests/" + open + "/applications", "{}", driver).body(), "shipmentApplicationId");
		long choi = userId("choi@test.com");

		assertEquals(Blocker.DRIVER, openWorkService.blocker(choi), "시드에 수락한 배차가 있는 기사");
		assertEquals(Blocker.NONE, openWorkService.blocker(userId("admin@test.com")));

		openWorkService.closeOpenItems(choi);
		assertEquals("WITHDRAWN", jdbc.queryForObject("select status from shipment_applications where shipment_application_id = ?",
				String.class, Long.parseLong(application)), "검토 중이던 지원서는 철회됨");
		cancelRequest(shipper, open);
	}
}
