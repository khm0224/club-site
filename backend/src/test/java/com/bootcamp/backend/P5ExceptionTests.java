package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.bootcamp.backend.recurring.service.RecurringGenerationService;

/** P5-3 정기 배송 날짜 예외 SKIP · EXTRA · OVERRIDE (수정_단순 5-2). 요청 복사 · 정리 도우미는 P5TestBase */
class P5ExceptionTests extends P5TestBase {

	@Autowired
	private RecurringGenerationService generation;

	@Test
	void 쉬는_날을_정하면_그날은_안_만들어지고_지우면_규칙대로_돌아간다() throws Exception {
		LocalDate d = today.plusDays(2);
		long template = templateWithStopsAndItems(null, null);
		String token = login("hwaju@test.com");
		String rule = createRule(token, template, "[\"" + dow(d) + "\"]", "09:00", today.plusDays(1), today.plusDays(30), 2);
		try {
			Res skip = create(token, rule, d, "SKIP", null, null, "  설 연휴  ");
			assertEquals(201, skip.status(), skip.body());
			assertEquals("SKIP", field(skip.body(), "exceptionType"));
			assertEquals("쉬는 날", field(skip.body(), "exceptionTypeLabel"));
			assertEquals("설 연휴", field(skip.body(), "reason"), "사유는 앞뒤 공백을 뺌");
			assertEquals("false", field(skip.body(), "applied"));
			String id = field(skip.body(), "exceptionId");
			assertTrue(get("/api/recurring/" + rule + "/exceptions", token).body().contains("\"exceptionId\":" + id));

			generation.generate(d);
			assertEquals("0", one("select count(*) from recurring_shipment_runs where recurring_id = " + rule), "쉬는 날은 안 만듦");

			assertEquals(200, delete(token, rule, id).status());
			generation.generate(d);
			assertEquals("1", one("select count(*) from recurring_shipment_runs where recurring_id = " + rule), "지우면 규칙대로");
			assertEquals("2", one("select count(*) from shipments where recurring_id = " + rule));
		} finally {
			purge(rule, template);
		}
	}

	@Test
	void 추가_운행과_시각_대수_변경은_만들_때_그_값을_쓴다() throws Exception {
		LocalDate regular = today.plusDays(2); // 반복 요일
		LocalDate extra = today.plusDays(3); // 다른 요일
		long template = templateWithStopsAndItems(null, null);
		String token = login("hwaju@test.com");
		String rule = createRule(token, template, "[\"" + dow(regular) + "\"]", "09:00", today.plusDays(1), today.plusDays(30), 1);
		try {
			assertEquals(201, create(token, rule, extra, "EXTRA", "14:00", 2, null).status());
			assertEquals(201, create(token, rule, regular, "OVERRIDE", "07:30", null, null).status());

			generation.generate(regular);
			generation.generate(extra);
			assertEquals("07:30:00|1", one("select planned_pickup_time || '|' || planned_vehicle_count from recurring_shipment_runs"
					+ " where recurring_id = " + rule + " and service_date = '" + regular + "'"));
			assertEquals("14:00:00|2", one("select planned_pickup_time || '|' || planned_vehicle_count from recurring_shipment_runs"
					+ " where recurring_id = " + rule + " and service_date = '" + extra + "'"));
		} finally {
			purge(rule, template);
		}
	}

	@Test
	void 이미_만들어진_날을_쉬는_날로_정하면_그날_요청을_모두_취소한다() throws Exception {
		LocalDate d1 = today.plusDays(2);
		LocalDate d2 = today.plusDays(3);
		long template = templateWithStopsAndItems(null, null);
		String token = login("hwaju@test.com");
		String rule = createRule(token, template, "[\"" + dow(d1) + "\",\"" + dow(d2) + "\"]", "09:00", today.plusDays(1),
				today.plusDays(30), 3);
		try {
			generation.generate(d1);
			generation.generate(d2);

			Res skip = create(token, rule, d1, "SKIP", null, null, "고객 휴무");
			assertEquals(201, skip.status(), skip.body());
			assertEquals("true", field(skip.body(), "applied"));
			assertEquals(List.of("CANCELLED|3"), rows("select s.status || '|' || count(*) from shipments s join recurring_shipment_runs r"
					+ " on r.recurring_run_id = s.recurring_run_id where r.recurring_id = " + rule + " and r.service_date = '" + d1
					+ "' group by s.status"), "그날 3건이 모두 취소");
			assertEquals(List.of("REQUESTED|3"), rows("select s.status || '|' || count(*) from shipments s join recurring_shipment_runs r"
					+ " on r.recurring_run_id = s.recurring_run_id where r.recurring_id = " + rule + " and r.service_date = '" + d2
					+ "' group by s.status"), "다른 날은 그대로");
			assertEquals("3", one("select count(*) from shipment_status_histories h join shipments s on s.shipment_id = h.shipment_id"
					+ " join recurring_shipment_runs r on r.recurring_run_id = s.recurring_run_id where r.recurring_id = " + rule
					+ " and r.service_date = '" + d1 + "' and h.to_status = 'CANCELLED' and h.from_status = 'REQUESTED'"
					+ " and h.reason = '정기 배송 쉬는 날 · 고객 휴무' and h.changed_by_user_id is not null"));
			assertEquals("1", one("select count(*) from recurring_shipment_runs where recurring_id = " + rule + " and service_date = '" + d1 + "'"),
					"회차는 그대로");

			// 반영된 예외는 지울 수 없음 (취소한 요청을 되살리지 못하므로)
			Res del = delete(token, rule, field(skip.body(), "exceptionId"));
			assertEquals(409, del.status(), del.body());
			assertEquals("이미 요청에 반영된 예외라 지울 수 없습니다.", field(del.body(), "message"));

			// 이미 만들어진 날의 시각 · 대수 변경은 아직 못 함
			Res override = create(token, rule, d2, "OVERRIDE", "07:00", null, null);
			assertEquals(409, override.status(), override.body());
			assertEquals("이미 요청이 만들어진 날입니다. 그날 요청을 취소하거나 '쉬기'로 정해 주세요.", field(override.body(), "message"));
		} finally {
			purge(rule, template);
		}
	}

	@Test
	void 하나라도_배차가_시작됐으면_아무것도_취소하지_않고_409() throws Exception {
		LocalDate d = today.plusDays(2);
		long template = templateWithStopsAndItems(null, null);
		String token = login("hwaju@test.com");
		String rule = createRule(token, template, "[\"" + dow(d) + "\"]", "09:00", today.plusDays(1), today.plusDays(30), 3);
		try {
			generation.generate(d);
			execute("update shipments set status = 'ASSIGNED' where recurring_id = " + rule + " and recurring_slot_no = 2");

			Res skip = create(token, rule, d, "SKIP", null, null, null);
			assertEquals(409, skip.status(), skip.body());
			assertEquals("이미 배차가 시작된 요청이 있어 쉬는 날로 정할 수 없습니다. 배차를 먼저 취소해 주세요.", field(skip.body(), "message"));
			assertEquals("REQUESTED,ASSIGNED,REQUESTED", one("select string_agg(status, ',' order by recurring_slot_no) from shipments"
					+ " where recurring_id = " + rule), "전부 되돌려짐 (1번 · 3번도 취소되지 않음)");
			assertEquals("0", one("select count(*) from recurring_shipment_exceptions where recurring_id = " + rule));
		} finally {
			purge(rule, template);
		}
	}

	@Test
	void 잘못된_입력은_400_같은_날짜는_409() throws Exception {
		LocalDate regular = today.plusDays(2);
		LocalDate other = today.plusDays(3);
		long template = templateWithStopsAndItems(null, null);
		String token = login("hwaju@test.com");
		String rule = createRule(token, template, "[\"" + dow(regular) + "\"]", "09:00", today.plusDays(1), today.plusDays(30), 1);
		try {
			assertBad(create(token, rule, today.minusDays(1), "SKIP", null, null, null), "지난 날짜는 예외로 정할 수 없습니다.");
			assertBad(create(token, rule, today.plusDays(400), "EXTRA", null, null, null), "너무 먼 날짜입니다. 오늘부터 366일 안에서 정해 주세요.");
			assertBad(create(token, rule, regular, "SKIP", "09:00", null, null), "쉬는 날에는 시각이나 대수를 정하지 않습니다.");
			assertBad(create(token, rule, regular, "SKIP", null, 2, null), "쉬는 날에는 시각이나 대수를 정하지 않습니다.");
			assertBad(create(token, rule, regular, "OVERRIDE", null, null, null), "바꿀 시각이나 대수 중 하나는 입력해 주세요.");
			assertBad(create(token, rule, regular, "OVERRIDE", null, 0, null), "차량 대수는 1대 이상 10대 이하로 입력해 주세요.");
			assertBad(create(token, rule, regular, "OVERRIDE", null, 11, null), "차량 대수는 1대 이상 10대 이하로 입력해 주세요.");
			assertBad(create(token, rule, other, "OVERRIDE", "07:00", null, null), "반복 요일이 아니거나 기간 밖인 날입니다. 그날 운행하려면 '추가 운행'을 쓰세요.");
			assertBad(create(token, rule, other, "SKIP", null, null, null), "반복 요일이 아니거나 기간 밖인 날입니다. 그날 운행하려면 '추가 운행'을 쓰세요.");
			assertBad(create(token, rule, regular, "EXTRA", null, null, null), "이미 운행하는 날입니다. 시각이나 대수만 바꾸려면 '시각 · 대수 변경'을 쓰세요.");
			assertBad(create(token, rule, regular, "SKIP", null, null, "가".repeat(501)), "사유는 500자 이내로 입력해 주세요.");
			assertEquals("0", one("select count(*) from recurring_shipment_exceptions where recurring_id = " + rule), "검사에 걸리면 안 만들어짐");

			assertEquals(201, create(token, rule, regular, "SKIP", null, null, null).status());
			Res dup = create(token, rule, regular, "SKIP", null, null, null);
			assertEquals(409, dup.status(), dup.body());
			assertEquals("그 날짜에는 이미 예외가 있습니다. 지운 뒤 다시 정해 주세요.", field(dup.body(), "message"));
			assertEquals(201, create(token, rule, other, "EXTRA", null, null, null).status(), "추가 운행은 반복 요일이 아닌 날에만");
			assertEquals(201, create(token, rule, today.plusDays(40), "EXTRA", null, 2, null).status(), "기간 밖 추가 운행 허용");
		} finally {
			purge(rule, template);
		}
	}

	@Test
	void 일시_중지는_허용_종료는_막고_남의_규칙은_못_건드린다() throws Exception {
		LocalDate d = today.plusDays(2);
		long template = templateWithStopsAndItems(null, null);
		String token = login("hwaju@test.com");
		String rule = createRule(token, template, "[\"" + dow(d) + "\"]", "09:00", today.plusDays(1), today.plusDays(30), 1);
		try {
			String id = field(create(token, rule, d, "SKIP", null, null, null).body(), "exceptionId");

			// 남의 규칙: 같은 번호로도 못 건드림 / 존재하지 않는 예외 번호 404
			String other = signupCompany();
			assertEquals(403, get("/api/recurring/" + rule + "/exceptions", other).status());
			assertEquals(403, create(other, rule, d.plusDays(7), "SKIP", null, null, null).status());
			assertEquals(403, delete(other, rule, id).status());
			assertEquals(404, delete(token, rule, "999999").status());
			assertEquals(404, create(token, "999999", d, "SKIP", null, null, null).status());
			assertEquals(403, get("/api/recurring/" + rule + "/exceptions", login("choi@test.com")).status(), "기사 계정은 못 씀");
			assertEquals(401, get("/api/recurring/" + rule + "/exceptions", null).status());

			assertEquals(200, post("/api/recurring/" + rule + "/pause", null, token).status());
			assertEquals(201, create(token, rule, d.plusDays(7), "SKIP", null, null, null).status(), "일시 중지 중에도 정할 수 있음");

			assertEquals(200, post("/api/recurring/" + rule + "/end", null, token).status());
			Res ended = create(token, rule, d.plusDays(14), "SKIP", null, null, null);
			assertEquals(409, ended.status(), ended.body());
			assertEquals("종료된 정기 배송에는 예외를 정하거나 지울 수 없습니다.", field(ended.body(), "message"));
			assertEquals(409, delete(token, rule, id).status());
		} finally {
			purge(rule, template);
		}
	}

	// ===== 준비 =====

	private Res create(String token, String rule, LocalDate date, String type, String time, Integer count, String reason)
			throws Exception {
		return post("/api/recurring/" + rule + "/exceptions", "{\"serviceDate\":\"" + date + "\",\"exceptionType\":\"" + type + "\""
				+ (time == null ? "" : ",\"pickupTime\":\"" + time + "\"")
				+ (count == null ? "" : ",\"vehicleCount\":" + count)
				+ (reason == null ? "" : ",\"reason\":\"" + reason + "\"") + "}", token);
	}

	private Res delete(String token, String rule, String exceptionId) throws Exception {
		return request("DELETE", "/api/recurring/" + rule + "/exceptions/" + exceptionId, null, "Authorization", "Bearer " + token);
	}

	private void assertBad(Res r, String message) {
		assertEquals(400, r.status(), r.body());
		assertEquals(message, field(r.body(), "message"));
	}

	/** 가입만 한 다른 회사 화주 (남의 규칙 권한 확인용) */
	private String signupCompany() throws Exception {
		String email = "p5-ex-" + System.nanoTime() + "@test.com";
		Res signup = post("/api/auth/signup/company", "{\"email\":\"" + email + "\",\"password\":\"password123\","
				+ "\"name\":\"다른화주\",\"phone\":\"010-1234-5678\",\"companyName\":\"다른물산\",\"businessNumber\":\""
				+ randomBusinessNumber() + "\",\"agreeTerms\":true,\"agreePrivacy\":true}", null);
		assertEquals(201, signup.status(), signup.body());
		return login(email);
	}
}
