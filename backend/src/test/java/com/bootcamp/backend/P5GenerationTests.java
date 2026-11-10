package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Connection;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.bootcamp.backend.common.util.BusinessNumbers;
import com.bootcamp.backend.recurring.service.RecurringGenerationService;
import com.bootcamp.backend.support.Ver18Database;
import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * P5-2 정기 배송 자동 생성 (수정_단순 5-2). 원본 요청은 시드 ①을 복사한 "틀"(경유지 · 화물 항목을 붙임)을 쓰고,
 * 테스트가 끝나면 만든 요청 · 회차 · 규칙 · 틀을 모두 지워서 다른 테스트의 요청 목록을 어지럽히지 않음.
 * 새벽 스케줄러는 꺼 두고(app.recurring.scheduler-enabled=false) 생성 서비스를 직접 부름
 */
class P5GenerationTests extends Ver18SpringTest {

	private final LocalDate today = LocalDate.now();

	@Autowired
	private RecurringGenerationService generation;

	@Test
	void 회차_1행과_대수만큼_요청이_같은_묶음으로_복사되어_만들어진다() throws Exception {
		LocalDate date = today.plusDays(2);
		long template = templateWithStopsAndItems(null, null);
		String token = login("hwaju@test.com");
		String rule = createRule(token, template, "[\"" + dow(date) + "\"]", "09:00", today.plusDays(1), today.plusDays(30), 3);
		try {
			generation.generate(date);

			assertEquals(List.of("09:00:00|3|" + date), rows("select planned_pickup_time || '|' || planned_vehicle_count"
					+ " || '|' || service_date from recurring_shipment_runs where recurring_id = " + rule));
			assertEquals("3", one("select count(*) from shipments where recurring_id = " + rule));
			assertEquals("1,2,3", one("select string_agg(recurring_slot_no::text, ',' order by recurring_slot_no)"
					+ " from shipments where recurring_id = " + rule), "순번 1..N");
			assertEquals("1", one("select count(distinct group_id) from shipments where recurring_id = " + rule),
					"같은 묶음(group_id)");
			assertEquals("3", one("select count(*) from recurring_shipment_runs r join shipments s on s.group_id = r.group_id"
					+ " and s.recurring_run_id = r.recurring_run_id where r.recurring_id = " + rule),
					"회차의 group_id 와 요청의 묶음이 같음");

			// 조건은 원본 그대로, 상차 시각은 회차 날짜 + 확정 시각
			assertEquals("REQUESTED|" + date + " 09:00:00|OTHER", one("select distinct status || '|' || pickup_at::text || '|'"
					+ " || request_channel from shipments where recurring_id = " + rule));
			assertEquals("3", one("select count(*) from shipments s join shipments t on t.shipment_id = " + template
					+ " where s.recurring_id = " + rule + " and s.sender_user_id = t.sender_user_id"
					+ " and s.sender_company_id = t.sender_company_id and s.pickup_address = t.pickup_address"
					+ " and s.delivery_address = t.delivery_address and s.estimated_fare = t.estimated_fare"
					+ " and s.required_tonnage = t.required_tonnage and s.cargo_weight_kg = t.cargo_weight_kg"
					+ " and s.max_onboard_weight_kg = t.max_onboard_weight_kg"), "주소 · 화물 · 차량 · 운임은 원본 그대로");
			// 원본의 하차 기한 간격이 그대로
			assertEquals(one("select (delivery_due_at - pickup_at)::text from shipments where shipment_id = " + template),
					one("select distinct (delivery_due_at - pickup_at)::text from shipments where recurring_id = " + rule));
			// 1-5 확인 기록은 규칙의 값, 등록한 사람은 규칙을 만든 사람
			assertEquals("2026-11-06", one("select distinct excluded_cargo_notice_version from shipments where recurring_id = " + rule));
			assertEquals("1", one("select count(distinct s.excluded_cargo_confirmed_at) from shipments s join recurring_shipments r"
					+ " on r.recurring_id = s.recurring_id and r.excluded_cargo_confirmed_at = s.excluded_cargo_confirmed_at"
					+ " where s.recurring_id = " + rule));
			assertEquals(one("select user_id from users where email = 'hwaju@test.com'"),
					one("select distinct created_by_user_id from shipments where recurring_id = " + rule));

			// 상태 이력: 요청마다 SYSTEM 이 만든 REQUESTED 1행
			assertEquals("3", one("select count(*) from shipment_status_histories h join shipments s on s.shipment_id = h.shipment_id"
					+ " where s.recurring_id = " + rule + " and h.changed_by_type = 'SYSTEM' and h.changed_by_user_id is null"
					+ " and h.to_status = 'REQUESTED' and h.from_status is null"));

			// 경유지 · 화물 항목 복사: 요청마다 경유지 1 + 항목 2, 항목은 그 요청의 복사된 경유지에 연결, 도착 예정은 같은 간격
			assertEquals("3|3", one("select count(distinct s.shipment_id) || '|' || count(*) from shipments s join shipment_stops p"
					+ " on p.shipment_id = s.shipment_id where s.recurring_id = " + rule));
			assertEquals("6", one("select count(*) from shipment_cargo_items i join shipments s on s.shipment_id = i.shipment_id"
					+ " where s.recurring_id = " + rule));
			assertEquals("0", one("select count(*) from shipment_cargo_items i join shipments s on s.shipment_id = i.shipment_id"
					+ " join shipment_stops p on p.stop_id = i.delivery_stop_id where s.recurring_id = " + rule
					+ " and p.shipment_id <> i.shipment_id"), "항목은 자기 요청의 경유지만 가리킴");
			assertEquals("3", one("select count(*) from shipment_cargo_items i join shipments s on s.shipment_id = i.shipment_id"
					+ " where s.recurring_id = " + rule + " and i.delivery_stop_id is not null"));
			assertEquals("1", one("select count(distinct (p.scheduled_at - s.pickup_at)::text) from shipment_stops p join shipments s"
					+ " on s.shipment_id = p.shipment_id where s.recurring_id = " + rule));
			assertEquals("02:00:00", one("select distinct (p.scheduled_at - s.pickup_at)::text from shipment_stops p join shipments s"
					+ " on s.shipment_id = p.shipment_id where s.recurring_id = " + rule), "원본의 경유지 도착 간격 (상차 + 2시간)");
		} finally {
			purge(rule, template);
		}
	}

	@Test
	void 두_번_돌려도_중복으로_만들지_않는다() throws Exception {
		LocalDate date = today.plusDays(2);
		long template = templateWithStopsAndItems(null, null);
		String rule = createRule(login("hwaju@test.com"), template, "[\"" + dow(date) + "\"]", "10:00", today.plusDays(1),
				today.plusDays(30), 2);
		try {
			generation.generate(date);
			generation.generate(date);
			generation.generateUpcoming(today); // 내일 · 모레 · 3일 뒤를 다시 훑어도 같음

			assertEquals("1", one("select count(*) from recurring_shipment_runs where recurring_id = " + rule));
			assertEquals("2", one("select count(*) from shipments where recurring_id = " + rule));
			assertEquals("2", one("select count(*) from shipment_status_histories h join shipments s on s.shipment_id = h.shipment_id"
					+ " where s.recurring_id = " + rule));
		} finally {
			purge(rule, template);
		}
	}

	@Test
	void 요일_기간_상태가_맞지_않으면_만들지_않는다() throws Exception {
		LocalDate date = today.plusDays(2);
		long template = templateWithStopsAndItems(null, null);
		String token = login("hwaju@test.com");
		// 반복 요일은 date 의 요일, 기간은 내일 ~ 모레+5일 (다음 주 같은 요일은 기간 밖)
		String rule = createRule(token, template, "[\"" + dow(date) + "\"]", "09:00", today.plusDays(1), date.plusDays(5), 1);
		try {
			generation.generate(date.plusDays(1)); // 다른 요일
			generation.generate(date.plusDays(7)); // 같은 요일이지만 종료일 뒤
			assertEquals("0", one("select count(*) from recurring_shipment_runs where recurring_id = " + rule));

			assertEquals(200, post("/api/recurring/" + rule + "/pause", null, token).status());
			generation.generate(date);
			assertEquals("0", one("select count(*) from recurring_shipment_runs where recurring_id = " + rule), "일시 중지");

			assertEquals(200, post("/api/recurring/" + rule + "/resume", null, token).status());
			assertEquals(200, post("/api/recurring/" + rule + "/end", null, token).status());
			generation.generate(date);
			assertEquals("0", one("select count(*) from recurring_shipment_runs where recurring_id = " + rule), "종료");

			assertEquals(409, post("/api/recurring/" + rule + "/resume", null, token).status());
		} finally {
			purge(rule, template);
		}
	}

	@Test
	void 날짜_예외_SKIP_EXTRA_OVERRIDE_를_따른다() throws Exception {
		LocalDate d1 = today.plusDays(2); // 반복 요일
		LocalDate d2 = today.plusDays(3); // 다른 요일 (EXTRA)
		LocalDate d3 = d1.plusDays(7); // 다음 주 같은 요일 (OVERRIDE)
		LocalDate d4 = today.plusDays(40); // 기간 밖 (EXTRA)
		long template = templateWithStopsAndItems(null, null);
		String rule = createRule(login("hwaju@test.com"), template, "[\"" + dow(d1) + "\"]", "09:00", today.plusDays(1),
				today.plusDays(30), 1);
		try {
			execute("insert into recurring_shipment_exceptions (recurring_id, service_date, exception_type, created_at)"
					+ " values (" + rule + ", '" + d1 + "', 'SKIP', now())");
			long extra = Long.parseLong(one("insert into recurring_shipment_exceptions (recurring_id, service_date, exception_type,"
					+ " pickup_time, vehicle_count, created_at) values (" + rule + ", '" + d2 + "', 'EXTRA', '14:00', 2, now())"
					+ " returning exception_id"));
			execute("insert into recurring_shipment_exceptions (recurring_id, service_date, exception_type, pickup_time, created_at)"
					+ " values (" + rule + ", '" + d3 + "', 'OVERRIDE', '07:30', now())");
			execute("insert into recurring_shipment_exceptions (recurring_id, service_date, exception_type, created_at)"
					+ " values (" + rule + ", '" + d4 + "', 'EXTRA', now())");

			for (LocalDate d : new LocalDate[] { d1, d2, d3, d4 }) {
				generation.generate(d);
			}

			assertEquals("0", one("select count(*) from recurring_shipment_runs where recurring_id = " + rule + " and service_date = '" + d1 + "'"),
					"SKIP: 반복 요일인데도 쉼");
			assertEquals("14:00:00|2|" + extra, one("select planned_pickup_time || '|' || planned_vehicle_count || '|' || source_exception_id"
					+ " from recurring_shipment_runs where recurring_id = " + rule + " and service_date = '" + d2 + "'"),
					"EXTRA: 요일 아닌 날 추가, 시각 · 대수는 예외 값, 적용한 예외가 남음");
			assertEquals("2", one("select count(*) from shipments s join recurring_shipment_runs r on r.recurring_run_id = s.recurring_run_id"
					+ " where r.recurring_id = " + rule + " and r.service_date = '" + d2 + "' and s.pickup_at::time = '14:00'"));
			assertEquals("07:30:00|1", one("select planned_pickup_time || '|' || planned_vehicle_count from recurring_shipment_runs"
					+ " where recurring_id = " + rule + " and service_date = '" + d3 + "'"), "OVERRIDE: 시각만 바꾸고 대수는 규칙 값");
			assertEquals("09:00:00|1", one("select planned_pickup_time || '|' || planned_vehicle_count from recurring_shipment_runs"
					+ " where recurring_id = " + rule + " and service_date = '" + d4 + "'"), "기간 밖 EXTRA, 값 없으면 규칙 값");
		} finally {
			purge(rule, template);
		}
	}

	@Test
	void 원본_요청자를_쓸_수_없으면_만들지_않고_상차_1시간_전이면_건너뛴다() throws Exception {
		// 인증이 끝난 다른 회사 화주가 만든 틀 (요청자를 바꿔 끼움)
		String email = "p5-gen-" + System.nanoTime() + "@test.com";
		Res signup = post("/api/auth/signup/company", "{\"email\":\"" + email + "\",\"password\":\"password123\","
				+ "\"name\":\"정지화주\",\"phone\":\"010-1234-5678\",\"companyName\":\"정지물산\",\"businessNumber\":\""
				+ randomBusinessNumber() + "\",\"agreeTerms\":true,\"agreePrivacy\":true}", null);
		assertEquals(201, signup.status(), signup.body());
		String userId = one("select user_id from users where email = '" + email + "'");
		String companyId = one("select company_id from company_members where user_id = " + userId);
		execute("update companies set verification_status = 'APPROVED', verified_at = now() where company_id = " + companyId);
		long template = templateWithStopsAndItems(userId, companyId);

		LocalDate d1 = today.plusDays(2);
		LocalDate d2 = today.plusDays(3);
		String rule = createRule(login(email), template, "[\"" + dow(d1) + "\",\"" + dow(d2) + "\"]", "09:00", today.plusDays(1),
				today.plusDays(30), 1);
		try {
			generation.generate(d1);
			assertEquals("1", one("select count(*) from recurring_shipment_runs where recurring_id = " + rule), "정상이면 만들어짐");

			execute("update users set status = 'SUSPENDED' where user_id = " + userId);
			generation.generate(d2);
			assertEquals("1", one("select count(*) from recurring_shipment_runs where recurring_id = " + rule),
					"요청자가 정지되면 그 날짜는 만들지 않음");

			// 이미 지난 날짜(상차 시각이 현재 + 1시간보다 앞): 규칙 기간을 과거로 당겨서 확인
			execute("update users set status = 'ACTIVE' where user_id = " + userId);
			LocalDate yesterday = today.minusDays(1);
			execute("update recurring_shipments set repeat_days = '" + dow(yesterday) + "', start_date = '" + today.minusDays(5)
					+ "' where recurring_id = " + rule);
			generation.generate(yesterday);
			assertEquals("0", one("select count(*) from recurring_shipment_runs where recurring_id = " + rule + " and service_date = '"
					+ yesterday + "'"), "상차 시각이 지났거나 1시간이 안 남으면 만들지 않음");
		} finally {
			purge(rule, template);
		}
	}

	@Test
	void 관리자만_생성을_바로_돌릴_수_있고_날짜를_주면_그날만() throws Exception {
		LocalDate date = today.plusDays(2);
		long template = templateWithStopsAndItems(null, null);
		String rule = createRule(login("hwaju@test.com"), template, "[\"" + dow(date) + "\"]", "09:00", today.plusDays(1),
				today.plusDays(30), 1);
		try {
			assertEquals(403, post("/api/admin/recurring/generate", null, login("hwaju@test.com")).status(), "화주는 못 씀");
			assertEquals(403, post("/api/admin/recurring/generate", null, login("choi@test.com")).status(), "기사도 못 씀");
			assertEquals(401, post("/api/admin/recurring/generate", null, null).status());

			String admin = login("admin@test.com");
			Res other = post("/api/admin/recurring/generate?date=" + date.plusDays(1), null, admin);
			assertEquals(200, other.status(), other.body());
			assertEquals("0", one("select count(*) from recurring_shipment_runs where recurring_id = " + rule), "다른 날짜는 안 만듦");

			Res ok = post("/api/admin/recurring/generate?date=" + date, null, admin);
			assertEquals(200, ok.status(), ok.body());
			assertEquals("0", field(ok.body(), "failed"));
			assertEquals("1", one("select count(*) from recurring_shipment_runs where recurring_id = " + rule));

			// 날짜를 안 주면 내일 ~ 3일 뒤를 훑음 (이미 만든 날은 건너뜀 → 여러 번 눌러도 그대로)
			assertEquals(200, post("/api/admin/recurring/generate", null, admin).status());
			assertEquals("1", one("select count(*) from recurring_shipment_runs where recurring_id = " + rule));
		} finally {
			purge(rule, template);
		}
	}

	// ===== 준비 · 정리 =====

	private static String dow(LocalDate d) {
		return d.getDayOfWeek().name().substring(0, 3);
	}

	/** 규칙을 API 로 만들고 recurringId 를 돌려줌 (hwaju 또는 틀의 주인) */
	private String createRule(String token, long template, String days, String time, LocalDate start, LocalDate end, int count)
			throws Exception {
		Res r = post("/api/recurring", "{\"templateShipmentId\":" + template + ",\"repeatDays\":" + days + ",\"pickupTime\":\""
				+ time + "\",\"startDate\":\"" + start + "\",\"endDate\":\"" + end + "\",\"vehicleCount\":" + count
				+ ",\"excludedCargoConfirmed\":true}", token);
		assertEquals(201, r.status(), r.body());
		return field(r.body(), "recurringId");
	}

	/**
	 * 시드 ① 요청을 통째로 복사한 틀 (취소 상태라 공개 목록에 안 나옴) + 경유지 1곳(상차 2시간 뒤 도착) + 화물 항목 2개
	 * (하나는 그 경유지에 하차). senderUserId · senderCompanyId 를 주면 요청자를 그 사람으로 바꿈
	 */
	private long templateWithStopsAndItems(String senderUserId, String senderCompanyId) throws SQLException {
		String seed = one("select shipment_id from shipments where title like '[시드①]%' order by shipment_id limit 1");
		String cols = one("select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns"
				+ " where table_schema = 'public' and table_name = 'shipments' and column_name <> 'shipment_id'");
		long id = Long.parseLong(one("insert into shipments (" + cols + ") select " + cols + " from shipments where shipment_id = "
				+ seed + " returning shipment_id"));
		execute("update shipments set title = '[P5 틀 복사본]', status = 'CANCELLED'"
				+ (senderUserId == null ? "" : ", sender_user_id = " + senderUserId + ", created_by_user_id = " + senderUserId
						+ ", sender_company_id = " + senderCompanyId) + " where shipment_id = " + id);
		long stop = Long.parseLong(one("insert into shipment_stops (shipment_id, seq, stop_type, address, zonecode, sido, sigungu,"
				+ " lat, lng, contact_name, contact_phone, scheduled_at) select " + id + ", 1, 'DROPOFF', '경기 안성시 공도읍 1', '17500',"
				+ " '경기', '안성시', 37.0, 127.2, '경유담당', '010-1111-2222', pickup_at + interval '2 hours' from shipments"
				+ " where shipment_id = " + id + " returning stop_id"));
		execute("insert into shipment_cargo_items (shipment_id, name, weight_kg, quantity, quantity_unit, pickup_stop_id,"
				+ " delivery_stop_id, created_at) values (" + id + ", '볼트', 100, 5, 'BOX', null, " + stop + ", now()),"
				+ " (" + id + ", '너트', 50, 2, 'PALLET', null, null, now())");
		return id;
	}

	/** 만든 요청 · 회차 · 예외 · 규칙 · 틀을 지움 (외래키 순서) */
	private void purge(String rule, long template) throws SQLException {
		String made = "select shipment_id from shipments where recurring_id = " + rule;
		execute("delete from shipment_status_histories where shipment_id in (" + made + ")");
		execute("delete from shipment_cargo_items where shipment_id in (" + made + ")");
		execute("delete from shipment_stops where shipment_id in (" + made + ")");
		execute("delete from shipments where recurring_id = " + rule);
		execute("delete from recurring_shipment_runs where recurring_id = " + rule);
		execute("delete from recurring_shipment_exceptions where recurring_id = " + rule);
		execute("delete from recurring_shipments where recurring_id = " + rule);
		execute("delete from shipment_cargo_items where shipment_id = " + template);
		execute("delete from shipment_stops where shipment_id = " + template);
		execute("delete from shipments where shipment_id = " + template);
	}

	private static String randomBusinessNumber() {
		String head = String.format("%09d", Math.floorMod(System.nanoTime(), 1_000_000_000L));
		for (int last = 0; last <= 9; last++) {
			if (BusinessNumbers.isValid(head + last)) {
				return head + last;
			}
		}
		throw new AssertionError("검증번호를 못 찾음: " + head);
	}

	private static String one(String sql) throws SQLException {
		List<String> r = rows(sql);
		assertTrue(!r.isEmpty(), "결과 없음: " + sql);
		return r.get(0);
	}

	private static List<String> rows(String sql) throws SQLException {
		try (Connection c = Ver18Database.get().getPostgresDatabase().getConnection();
				var rs = c.createStatement().executeQuery(sql)) {
			List<String> out = new ArrayList<>();
			while (rs.next()) {
				out.add(rs.getString(1));
			}
			return out;
		}
	}

	private static void execute(String sql) throws SQLException {
		try (Connection c = Ver18Database.get().getPostgresDatabase().getConnection()) {
			c.createStatement().execute(sql);
		}
	}
}
