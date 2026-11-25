package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Duration;

import org.junit.jupiter.api.Test;

/**
 * 3차 C1 ③ 일시 정지 (01_추가기능 C1 ⑤ · ⑥, 02_보안 SD3):
 * 관리자가 기간을 정해 줌(1~90일) / 새 일(요청 등록 · 지원 · 선정 · 배차 수락)만 막고 하던 운송 · 완료 확인 · 정산은 그대로 /
 * 기간이 끝나면 저절로 풀림 · 취소한 정지와 경고는 안 막음 / 제재 취소 · 목록 · 내 제재 보기.
 * (정기 배송 만들기 · 자동 생성은 ReportSuspensionRecurringTest)
 */
class ReportSuspensionTest extends ReportTestBase {

	private static final String TEXT = "약속한 시간에 오지 않았고 전화도 받지 않았어요";
	private static final String SAMPLE_REASON = "약속을 어기고 연락이 안 돼 일시 정지합니다";

	private String apply(String driverToken, String shipmentId) throws Exception {
		return post("/api/requests/" + shipmentId + "/applications", "{}", driverToken).body();
	}

	@Test
	void 관리자가_신고로_일시_정지를_주면_기간과_알림이_남고_하던_운송은_계속된다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		String admin = login("admin@test.com");
		Flow f = accepted(shipper, driver, "CARGO");
		String id = field(post("/api/reports", report(f.assignmentId(), "NO_SHOW", TEXT, null), shipper).body(), "reportId");
		String url = "/api/admin/reports/" + id + "/sanction";

		// 기간 규칙: 일시 정지는 1~90일 필수, 경고는 기간 없음, 영구 정지는 아직
		assertEquals(400, post(url, "{\"sanctionType\":\"SUSPENSION\",\"reason\":\"" + SAMPLE_REASON + "\"}", admin).status());
		assertEquals(400, post(url, "{\"sanctionType\":\"SUSPENSION\",\"reason\":\"" + SAMPLE_REASON + "\",\"days\":0}", admin).status());
		assertEquals(400, post(url, "{\"sanctionType\":\"SUSPENSION\",\"reason\":\"" + SAMPLE_REASON + "\",\"days\":91}", admin).status());
		assertEquals(400, post(url, "{\"sanctionType\":\"WARNING\",\"reason\":\"" + SAMPLE_REASON + "\",\"days\":7}", admin).status());
		assertEquals(409, post(url, "{\"sanctionType\":\"BAN\",\"reason\":\"" + SAMPLE_REASON + "\"}", admin).status(), "영구 정지는 진행 중인 운송이 있으면 거절 (ReportBanTest)");
		assertEquals(0, jdbc.queryForObject("select count(*) from user_sanctions", Integer.class));

		Res r = post(url, "{\"sanctionType\":\"SUSPENSION\",\"reason\":\"" + SAMPLE_REASON + "\",\"days\":7}", admin);
		assertEquals(200, r.status(), r.body());
		assertEquals("ACTION_TAKEN", field(r.body(), "status"));

		// 기록: 지금부터 7일
		var row = jdbc.queryForMap("select user_id, sanction_type, starts_at, ends_at from user_sanctions");
		assertEquals(userId("choi@test.com"), ((Number) row.get("user_id")).longValue());
		assertEquals("SUSPENSION", row.get("sanction_type"));
		Duration length = Duration.between(((Timestamp) row.get("starts_at")).toLocalDateTime(), ((Timestamp) row.get("ends_at")).toLocalDateTime());
		assertEquals(Duration.ofDays(7), length);

		// 알림: 종류 · 사유 · 기간만. 신고한 사람 이름 · 신고 글 없음
		assertEquals(1, notifications("choi@test.com", "일시 정지됐어요"));
		String body = jdbc.queryForObject("select body from notifications n join users u on u.user_id = n.user_id where u.email = 'choi@test.com' and n.title = '일시 정지됐어요'", String.class);
		assertTrue(body.contains(SAMPLE_REASON) && body.contains("까지") && body.contains("하던 운송과 정산은 그대로"), body);
		assertFalse(body.contains("이화주") || body.contains(TEXT), "신고자 · 신고 글 노출 금지: " + body);

		// 정지 중에도 하던 운송은 끝까지 (출발 · 상차 · 하차 · 화주 완료 확인이 모두 200)
		finish(f);

		// 내 제재 보기: 당사자에게는 사유가 보이고 관리자 이름 · 신고 글은 안 보임. 남의 것은 안 보임
		Res mine = get("/api/sanctions/me", driver);
		assertEquals(200, mine.status(), mine.body());
		assertEquals("일시 정지", field(mine.body(), "typeLabel"));
		assertEquals("true", field(mine.body(), "active"));
		assertTrue(mine.body().contains(SAMPLE_REASON), mine.body());
		assertFalse(mine.body().contains("관리자") || mine.body().contains(TEXT), mine.body());
		assertEquals(0, count(get("/api/sanctions/me", shipper).body(), "\"sanctionId\":"));
		assertEquals(403, get("/api/sanctions/me", admin).status(), "관리자는 화주 · 기사용 화면이 아님");

		// 관리자 목록: 지금 효력이 있는 것만 / 전체, 일반 회원은 못 봄
		Res active = get("/api/admin/sanctions?activeOnly=true", admin);
		assertEquals(1, count(active.body(), "\"sanctionId\":"));
		assertTrue(active.body().contains("\"userName\":\"최직영\""), active.body());
		assertEquals(1, count(get("/api/admin/sanctions", admin).body(), "\"sanctionId\":"));
		assertEquals(403, get("/api/admin/sanctions", driver).status());
	}

	@Test
	void 정지_중인_기사는_새_일을_못_받지만_하던_운송과_정산은_된다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		// 기사의 "진행 중 3건" 한도(시드 1건 포함)를 넘지 않는 순서: 수락한 운송 → 지원해 둠 → 선정만 된 배차
		Flow inProgress = accepted(shipper, driver, "CARGO"); // 정지 전에 이미 수락한 운송
		String early = newRequest(shipper, "CARGO"); // 정지 전에 지원해 둔 공고 (화주가 정지 뒤에 선정해 보는 용)
		String earlyApplication = field(apply(driver, early), "shipmentApplicationId");
		Flow pending = selected(shipper, driver, "CARGO"); // 선정만 되고 아직 수락 전
		String open = newRequest(shipper, "CARGO"); // 정지 뒤에 지원해 볼 공고

		suspend("choi@test.com", 60, 7 * 24 * 60, SAMPLE_REASON);

		// 새 지원 · 선정된 배차 수락은 403. 문구에는 끝나는 시각만 (사유는 화주도 볼 수 있는 자리라 뺌)
		Res applying = post("/api/requests/" + open + "/applications", "{}", driver);
		assertEquals(403, applying.status(), applying.body());
		String message = field(applying.body(), "message");
		assertTrue(message.startsWith("일시 정지 중이라 새 요청을 수락할 수 없습니다.") && message.endsWith("까지)"), message);
		assertFalse(message.contains(SAMPLE_REASON), "사유는 다른 사람이 볼 수 있는 문구에 넣지 않음: " + message);
		assertEquals(403, post("/api/assignments/" + pending.assignmentId() + "/accept", null, driver).status());

		// 화주가 정지 중인 기사를 선정하려 해도 막힘 (기존 규칙: 기사 조건 실패는 화주에게 400 + 같은 문구). 사유는 안 보임
		Res selecting = post("/api/applications/" + earlyApplication + "/select", "{}", shipper);
		assertEquals(400, selecting.status(), selecting.body());
		assertTrue(field(selecting.body(), "message").startsWith("일시 정지 중이라 새 요청을 수락할 수 없습니다."), selecting.body());
		assertFalse(selecting.body().contains(SAMPLE_REASON), selecting.body());

		// 하던 운송 · 정산 조회 · 선정된 배차를 거절하는 것은 그대로 됨
		finish(inProgress);
		assertEquals(200, get("/api/settlements/me", driver).status());
		assertEquals(200, post("/api/assignments/" + pending.assignmentId() + "/reject", "{\"reason\":\"정지 중이라 어려워요\"}", driver).status());

		cancelRequest(shipper, open);
		cancelRequest(shipper, early);
	}

	@Test
	void 기간이_끝나면_저절로_풀리고_취소한_정지와_경고는_막지_않는다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		String admin = login("admin@test.com");
		String open = newRequest(shipper, "CARGO");
		String url = "/api/requests/" + open + "/applications";
		// 마음대로 지원해 보고 바로 철회해서 다음 상태를 확인
		java.util.function.Supplier<Res> tryApply = () -> {
			try {
				return post(url, "{}", driver);
			} catch (Exception e) {
				throw new IllegalStateException(e);
			}
		};

		// 끝나기 1분 전: 아직 막힘
		long sanction = suspend("choi@test.com", 60, 1, SAMPLE_REASON);
		assertEquals(403, tryApply.get().status());

		// 끝난 지 1분: 풀림 (스케줄러 없이 시각만으로)
		jdbc.update("update user_sanctions set starts_at = localtimestamp - interval '2 hours', ends_at = localtimestamp - interval '1 minute' where sanction_id = ?", sanction);
		Res ok = tryApply.get();
		assertEquals(201, ok.status(), ok.body());
		assertEquals(200, post("/api/applications/" + field(ok.body(), "shipmentApplicationId") + "/withdraw", null, driver).status());

		// 기간 안이지만 관리자가 취소한 정지: 막지 않음 (취소 API)
		long active = suspend("choi@test.com", 5, 60, SAMPLE_REASON);
		assertEquals(403, tryApply.get().status());
		Res revoked = post("/api/admin/sanctions/" + active + "/revoke", "{\"reason\":\"이의 제기가 받아들여짐\"}", admin);
		assertEquals(200, revoked.status(), revoked.body());
		Res again = tryApply.get();
		assertEquals(201, again.status(), again.body());
		assertEquals(200, post("/api/applications/" + field(again.body(), "shipmentApplicationId") + "/withdraw", null, driver).status());

		// 경고만 받은 사람: 막지 않음
		jdbc.update("insert into user_sanctions (user_id, sanction_type, reason, starts_at, created_by_user_id, created_at) values (?, 'WARNING', '경고합니다', localtimestamp, ?, localtimestamp)",
				userId("choi@test.com"), userId("admin@test.com"));
		assertEquals(201, tryApply.get().status());

		cancelRequest(shipper, open);
	}

	@Test
	void 정지_중인_화주는_새_요청과_선정을_못_하지만_하던_운송의_완료_확인은_된다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		Flow delivered = accepted(shipper, driver, "CARGO");
		String id = delivered.assignmentId();
		assertEquals(200, post("/api/assignments/" + id + "/depart", null, driver).status());
		assertEquals(200, post("/api/assignments/" + id + "/pickup", null, driver).status());
		assertEquals(200, post("/api/assignments/" + id + "/complete", "{\"receiverName\":\"최하차\"}", driver).status()); // 화주 완료 확인 대기
		String open = newRequest(shipper, "CARGO");
		String application = field(apply(driver, open), "shipmentApplicationId");

		suspend("hwaju@test.com", 60, 7 * 24 * 60, SAMPLE_REASON);

		// 새 요청 등록 · 지원자 선정은 403. 본인에게는 사유와 끝나는 시각을 보여 줌
		Res creating = post("/api/requests", registrationBody(), shipper);
		assertEquals(403, creating.status(), creating.body());
		String message = field(creating.body(), "message");
		assertTrue(message.startsWith("일시 정지 중이라 새 운송 요청을 등록할 수 없습니다.") && message.contains(SAMPLE_REASON) && message.endsWith("까지)"), message);
		Res selecting = post("/api/applications/" + application + "/select", "{}", shipper);
		assertEquals(403, selecting.status(), selecting.body());
		assertTrue(field(selecting.body(), "message").contains("지원자를 선정할 수 없습니다"), selecting.body());

		// 하던 운송의 완료 확인 · 이미 올린 요청 취소 · 내 요청 보기는 그대로
		assertEquals(200, post("/api/requests/" + delivered.shipmentId() + "/confirm", null, shipper).status());
		assertEquals(200, get("/api/requests?size=5", shipper).status());
		cancelRequest(shipper, open);
	}

	@Test
	void 제재를_취소하면_사유와_취소한_관리자가_남고_한_번만_되며_당사자는_다시_쓸_수_있다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		String admin = login("admin@test.com");
		long sanction = suspend("choi@test.com", 5, 24 * 60, SAMPLE_REASON);
		String url = "/api/admin/sanctions/" + sanction + "/revoke";

		assertEquals(403, post(url, "{\"reason\":\"취소\"}", driver).status());
		assertEquals(400, post(url, "{}", admin).status());
		assertEquals(400, post(url, "{\"reason\":\"   \"}", admin).status());
		assertEquals(404, post("/api/admin/sanctions/999999999/revoke", "{\"reason\":\"취소\"}", admin).status());

		Res r = post(url, "{\"reason\":\"잘못 준 제재라 취소합니다\"}", admin);
		assertEquals(200, r.status(), r.body());
		assertEquals("false", field(r.body(), "active"));
		assertEquals(userId("admin@test.com"), jdbc.queryForObject("select revoked_by_user_id from user_sanctions where sanction_id = ?", Long.class, sanction));
		assertEquals("잘못 준 제재라 취소합니다", jdbc.queryForObject("select revoke_reason from user_sanctions where sanction_id = ?", String.class, sanction));
		assertEquals(409, post(url, "{\"reason\":\"한 번 더\"}", admin).status());

		// 당사자: 취소 알림(사유는 안 알림), 내 제재 보기에서 active=false · revoked=true, 줄은 지워지지 않음
		assertEquals(1, notifications("choi@test.com", "제재가 취소됐어요"));
		Res mine = get("/api/sanctions/me", driver);
		assertEquals("false", field(mine.body(), "active"));
		assertEquals("true", field(mine.body(), "revoked"));
		assertEquals(1, jdbc.queryForObject("select count(*) from user_sanctions", Integer.class));

		// 관리자 표시를 내리면 옛 토큰으로는 취소도 못 함
		long other = suspend("choi@test.com", 5, 24 * 60, SAMPLE_REASON);
		try {
			jdbc.update("update users set is_platform_admin = false where email = 'admin@test.com'");
			Res stale = post("/api/admin/sanctions/" + other + "/revoke", "{\"reason\":\"취소\"}", admin);
			assertEquals(403, stale.status(), stale.body());
			// 권한이 DB 역할로 정해져 URL 규칙(/api/admin/**)에서 먼저 막힘
			assertEquals("권한이 없습니다.", field(stale.body(), "message"));
		} finally {
			jdbc.update("update users set is_platform_admin = true where email = 'admin@test.com'");
		}
		assertEquals(null, jdbc.queryForObject("select revoked_at from user_sanctions where sanction_id = ?", Timestamp.class, other));
	}

	/** 요청 등록 본문 (ReportTestBase.newRequest 와 같은 내용, 등록 자체가 막히는지만 보면 됨) */
	private String registrationBody() {
		return """
				{
				  "title": "[C1] 정지 중 등록 시도",
				  "pickupAddress": "경기 평택시 포승읍 평택항로 100", "pickupZonecode": "17711",
				  "pickupSido": "경기", "pickupSigungu": "평택시", "pickupLat": 36.9921, "pickupLng": 127.1129,
				  "pickupContactName": "박상차", "pickupContactPhone": "010-4000-0001",
				  "pickupAt": "2099-04-01T09:00:00",
				  "deliveryAddress": "서울 성동구 성수이로 50", "deliveryZonecode": "04790",
				  "deliverySido": "서울", "deliverySigungu": "성동구", "deliveryLat": 37.5446, "deliveryLng": 127.0557,
				  "deliveryContactName": "최하차", "deliveryContactPhone": "010-4000-0002",
				  "deliveryDueAt": "2099-04-01T12:00:00",
				  "cargoType": "GENERAL_GOODS", "cargoPackagingType": "PALLET", "cargoQuantity": 2, "cargoWeightKg": 500,
				  "cargoTemperature": "AMBIENT", "excludedCargoConfirmed": true,
				  "requiredVehicleType": "CARGO", "requiredTonnage": 5.0, "distanceKm": 80,
				  "paymentMethod": "RECEIPT"
				}
				""";
	}
}
