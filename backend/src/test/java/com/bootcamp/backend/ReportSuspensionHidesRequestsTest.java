package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;

/**
 * 3차 C1: 일시 정지 중인 화주가 이미 올린 공고는 기사 공개 목록 · 상세 · 지원에서 숨김 (회의 질문 4 권장안).
 * - 숨는 것: 공개 목록, 공개 상세(404), 지원(404). 정지가 끝나거나 취소되면 다시 나타남
 * - 그대로인 것: 화주 본인의 요청 보기 · 취소, 이미 배차받은 기사의 운송, 경고 · 취소한 정지
 */
class ReportSuspensionHidesRequestsTest extends ReportTestBase {

	private static final String REASON = "약속을 어기고 연락이 안 돼 일시 정지합니다";

	private boolean listed(String driverToken, String shipmentId) throws Exception {
		Res r = get("/api/requests/open?size=50", driverToken);
		assertEquals(200, r.status(), r.body());
		return Pattern.compile("\"shipmentId\"\\s*:\\s*" + shipmentId + "(?!\\d)").matcher(r.body()).find();
	}

	@Test
	void 정지된_화주의_공고는_목록_상세_지원에서_숨고_정지가_끝나면_다시_보인다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		String id = newRequest(shipper, "CARGO");

		// 정지 전: 보임
		assertTrue(listed(driver, id));
		assertEquals(200, get("/api/requests/open/" + id, driver).status());

		// 정지 중: 목록에서 빠지고 상세 · 지원은 없는 요청과 같은 404
		long sanction = suspend("hwaju@test.com", 1, 60, REASON);
		assertFalse(listed(driver, id));
		assertEquals(404, get("/api/requests/open/" + id, driver).status());
		Res apply = post("/api/requests/" + id + "/applications", "{}", driver);
		assertEquals(404, apply.status(), apply.body());

		// 화주 본인은 자기 요청을 그대로 보고 취소할 수 있음 (새 일만 막으므로)
		assertEquals(200, get("/api/requests/" + id, shipper).status());

		// 취소하면 다시 보임
		jdbc.update("update user_sanctions set revoked_at = localtimestamp, revoked_by_user_id = ?, revoke_reason = '테스트' where sanction_id = ?",
				userId("admin@test.com"), sanction);
		assertTrue(listed(driver, id));
		assertEquals(200, get("/api/requests/open/" + id, driver).status());

		// 기간이 끝난 정지도 안 숨김
		suspend("hwaju@test.com", 120, -60, REASON);
		assertTrue(listed(driver, id));

		cancelRequest(shipper, id);
	}

	@Test
	void 경고는_공고를_숨기지_않는다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		String id = newRequest(shipper, "CARGO");
		jdbc.update("""
				insert into user_sanctions (user_id, sanction_type, reason, starts_at, created_by_user_id, created_at)
				values (?, 'WARNING', ?, localtimestamp, ?, localtimestamp)""", userId("hwaju@test.com"), REASON, userId("admin@test.com"));

		assertTrue(listed(driver, id));
		assertEquals(200, get("/api/requests/open/" + id, driver).status());
		cancelRequest(shipper, id);
	}

	@Test
	void 정지는_그_화주의_공고만_숨기고_다른_화주의_공고는_그대로다() throws Exception {
		String driver = login("choi@test.com");
		String shipper = login("hwaju@test.com");
		String id = newRequest(shipper, "CARGO");
		// hwaju 가 아닌 다른 사람이 정지: 기사 본인(choi)이 정지돼도 hwaju 의 공고는 그대로 보여야 함
		suspend("choi@test.com", 1, 60, REASON);

		assertTrue(listed(driver, id));
		cancelRequest(shipper, id);
	}

	@Test
	void 이미_배차받은_기사의_운송은_화주가_정지돼도_계속_보인다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		Flow f = accepted(shipper, driver, "CARGO");

		suspend("hwaju@test.com", 1, 60, REASON);

		// 내 배차가 있는 요청은 공개 조건과 상관없이 계속 열림 (하던 운송은 그대로)
		assertEquals(200, get("/api/requests/open/" + f.shipmentId(), driver).status());
		assertEquals(200, get("/api/assignments/" + f.assignmentId(), driver).status());
		finish(f);
	}
}
