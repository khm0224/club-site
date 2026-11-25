package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Connection;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.common.util.BusinessNumbers;
import com.bootcamp.backend.support.Ver18Database;
import com.bootcamp.backend.support.Ver18SpringTest;

/** P5-1 정기 배송 규칙 만들기 · 수정 · 일시 중지 · 다시 시작 · 종료 (수정_단순 5-2). 원본 요청 = 시드의 hwaju 요청 */
class P5RuleTests extends Ver18SpringTest {

	private final LocalDate today = LocalDate.now();

	@Test
	void 규칙을_만들면_요일이_정리되고_확인_기록이_남는다() throws Exception {
		String token = login("hwaju@test.com");
		long template = templateId();

		Res ok = create(token, template, "[\"fri\",\"TUE\",\"tue\"]", "09:00", today.plusDays(1), today.plusDays(60), null,
				null, true);
		assertEquals(201, ok.status(), ok.body());
		String id = field(ok.body(), "recurringId");
		assertEquals("\"repeatDays\":[\"TUE\",\"FRI\"]", ok.body().substring(ok.body().indexOf("\"repeatDays\""),
				ok.body().indexOf("\"repeatDays\"") + 26), "정규 순서 · 중복 제거: " + ok.body());
		assertEquals("화 · 금", field(ok.body(), "repeatDaysLabel"));
		assertEquals("ACTIVE", field(ok.body(), "status"));
		assertEquals("1", field(ok.body(), "vehicleCount"), "대수를 안 보내면 1");
		assertEquals("null", field(ok.body(), "preferredDriverId"));

		long hwaju = Long.parseLong(rows("select user_id from users where email = 'hwaju@test.com'").get(0));
		assertEquals(List.of("TUE,FRI|09:00:00|2026-11-06|true|" + hwaju + "|" + template),
				rows("select repeat_days || '|' || pickup_time || '|' || excluded_cargo_notice_version || '|'"
						+ " || (excluded_cargo_confirmed_at is not null) || '|' || created_by_user_id || '|' || template_shipment_id"
						+ " from recurring_shipments where recurring_id = " + id));
		assertTrue(get("/api/recurring", token).body().contains("\"recurringId\":" + id), "내 목록에 보임");

		end(token, id);
	}

	@Test
	void 잘못된_입력은_400() throws Exception {
		String token = login("hwaju@test.com");
		long t = templateId();
		LocalDate s = today.plusDays(1);
		LocalDate e = today.plusDays(30);
		List<String> before = ruleCount(); // 다른 테스트가 만든(종료된) 규칙도 있으므로 전후를 비교

		assertBad(create(token, t, "[]", "09:00", s, e, null, null, true), "반복 요일을 한 개 이상 골라 주세요.");
		assertBad(create(token, t, "[\"FUNDAY\"]", "09:00", s, e, null, null, true),
				"요일 값이 올바르지 않습니다. (MON · TUE · WED · THU · FRI · SAT · SUN)");
		assertBad(create(token, t, "[\"MON\"]", "09:00", s, e, null, null, false),
				"위험물 · 정밀 장비 · 해외 운송 화물이 아닌지 확인해 주세요.");
		assertBad(create(token, t, "[\"MON\"]", "09:00", today.minusDays(1), e, null, null, true), "시작일은 오늘 이후여야 합니다.");
		assertBad(create(token, t, "[\"MON\"]", "09:00", e, s, null, null, true), "종료일은 시작일 이후여야 합니다.");
		assertBad(create(token, t, "[\"MON\"]", "09:00", s, s.plusDays(367), null, null, true), "기간은 최대 366일까지 정할 수 있습니다.");
		assertBad(create(token, t, "[\"MON\"]", "09:00", s, e, 0, null, true), "차량 대수는 1대 이상 10대 이하로 입력해 주세요.");
		assertBad(create(token, t, "[\"MON\"]", "09:00", s, e, 11, null, true), "차량 대수는 1대 이상 10대 이하로 입력해 주세요.");
		assertBad(create(token, t, "[\"MON\"]", "09:00", s, e, null, 999999L, true), "우선 배정할 수 있는 기사가 아닙니다.");

		Res noTime = post("/api/recurring", "{\"templateShipmentId\":" + t + ",\"repeatDays\":[\"MON\"],\"startDate\":\""
				+ s + "\",\"endDate\":\"" + e + "\",\"excludedCargoConfirmed\":true}", token);
		assertEquals(400, noTime.status(), noTime.body());
		assertEquals("상차 시각을 입력해 주세요.", field(noTime.body(), "message"));

		assertEquals(before, ruleCount(), "검사에 걸리면 아무것도 안 만들어짐");
	}

	@Test
	void 우선_기사를_정하고_수정하고_비울_수_있다() throws Exception {
		String token = login("hwaju@test.com");
		long driverId = driverId("choi@test.com");

		// 원본 운송([시드②])을 맡은 기사 → 우선 기사로 정할 수 있음 (REPORT 15)
		Res ok = create(token, seed2TemplateId(), "[\"MON\"]", "08:30", today.plusDays(1), today.plusDays(30), 2, driverId, true);
		assertEquals(201, ok.status(), ok.body());
		String id = field(ok.body(), "recurringId");
		assertEquals(String.valueOf(driverId), field(ok.body(), "preferredDriverId"));
		assertEquals("2", field(ok.body(), "vehicleCount"));

		// 통째로 바꿈: 우선 기사를 빼면 없음. 시작일은 그대로
		LocalDate start = today.plusDays(1);
		Res changed = patch("/api/recurring/" + id, "{\"repeatDays\":[\"SAT\",\"MON\"],\"pickupTime\":\"10:00\","
				+ "\"startDate\":\"" + start + "\",\"endDate\":\"" + today.plusDays(90) + "\",\"vehicleCount\":3}", token);
		assertEquals(200, changed.status(), changed.body());
		assertEquals("월 · 토", field(changed.body(), "repeatDaysLabel"));
		assertEquals("10:00:00", field(changed.body(), "pickupTime"));
		assertEquals("3", field(changed.body(), "vehicleCount"));
		assertEquals("null", field(changed.body(), "preferredDriverId"));

		// 이미 시작한 규칙의 시작일을 과거로 옮기려는 것은 막음
		Res past = patch("/api/recurring/" + id, "{\"repeatDays\":[\"MON\"],\"pickupTime\":\"10:00\",\"startDate\":\""
				+ today.minusDays(3) + "\",\"endDate\":\"" + today.plusDays(90) + "\"}", token);
		assertEquals(400, past.status(), past.body());
		assertEquals("시작일은 오늘 이후여야 합니다.", field(past.body(), "message"));

		end(token, id);
	}

	@Test
	void 일시_중지_다시_시작_종료는_차례로_되고_종료는_되돌릴_수_없다() throws Exception {
		String token = login("hwaju@test.com");
		String id = field(create(token, templateId(), "[\"WED\"]", "09:00", today.plusDays(1), today.plusDays(30), null, null,
				true).body(), "recurringId");
		String base = "/api/recurring/" + id;

		assertEquals(409, post(base + "/resume", null, token).status(), "운행 중인 것은 다시 시작할 수 없음");
		Res paused = post(base + "/pause", null, token);
		assertEquals(200, paused.status(), paused.body());
		assertEquals("PAUSED", field(paused.body(), "status"));
		assertEquals(409, post(base + "/pause", null, token).status(), "두 번 일시 중지 불가");

		Res resumed = post(base + "/resume", null, token);
		assertEquals(200, resumed.status(), resumed.body());
		assertEquals("ACTIVE", field(resumed.body(), "status"));

		assertEquals("ENDED", field(end(token, id).body(), "status"));
		assertEquals(409, post(base + "/end", null, token).status(), "두 번 종료 불가");
		assertEquals(409, post(base + "/resume", null, token).status(), "종료는 되돌릴 수 없음");
		assertEquals(409, post(base + "/pause", null, token).status());
		Res edit = patch(base, "{\"repeatDays\":[\"MON\"],\"pickupTime\":\"10:00\",\"startDate\":\"" + today.plusDays(1)
				+ "\",\"endDate\":\"" + today.plusDays(10) + "\"}", token);
		assertEquals(409, edit.status(), edit.body());
		assertEquals("종료된 정기 배송은 바꿀 수 없습니다.", field(edit.body(), "message"));
	}

	@Test
	void 남의_요청_남의_규칙_기사_계정은_못_쓴다() throws Exception {
		String owner = login("hwaju@test.com");
		long t = templateId();
		String id = field(create(owner, t, "[\"THU\"]", "09:00", today.plusDays(1), today.plusDays(30), null, null, true)
				.body(), "recurringId");

		String other = signupCompany();
		Res foreignTemplate = create(other, t, "[\"THU\"]", "09:00", today.plusDays(1), today.plusDays(30), null, null, true);
		assertEquals(403, foreignTemplate.status(), foreignTemplate.body());
		assertEquals("내 요청만 정기 배송으로 설정할 수 있습니다.", field(foreignTemplate.body(), "message"));

		Res foreignRule = post("/api/recurring/" + id + "/pause", null, other);
		assertEquals(403, foreignRule.status(), foreignRule.body());
		assertEquals("내 정기 배송만 일시 중지할 수 있습니다.", field(foreignRule.body(), "message"));
		assertEquals("[]", field2(get("/api/recurring", other).body()), "남의 규칙은 내 목록에 없음");

		assertEquals(404, post("/api/recurring/999999/pause", null, owner).status());
		assertEquals(404, create(owner, 999999L, "[\"THU\"]", "09:00", today.plusDays(1), today.plusDays(30), null, null, true)
				.status());
		assertEquals(403, get("/api/recurring", login("choi@test.com")).status(), "기사 계정은 화주 전용 경로에 못 들어옴");
		assertEquals(401, get("/api/recurring", null).status());

		end(owner, id);
	}

	// ===== 준비 =====

	private Res create(String token, long template, String days, String time, LocalDate start, LocalDate end,
			Integer count, Long driverId, boolean confirmed) throws Exception {
		return post("/api/recurring", "{\"templateShipmentId\":" + template + ",\"repeatDays\":" + days
				+ ",\"pickupTime\":\"" + time + "\",\"startDate\":\"" + start + "\",\"endDate\":\"" + end + "\""
				+ (count == null ? "" : ",\"vehicleCount\":" + count)
				+ (driverId == null ? "" : ",\"preferredDriverId\":" + driverId)
				+ ",\"excludedCargoConfirmed\":" + confirmed + "}", token);
	}

	private Res end(String token, String id) throws Exception {
		return post("/api/recurring/" + id + "/end", null, token);
	}

	private void assertBad(Res r, String message) {
		assertEquals(400, r.status(), r.body());
		assertEquals(message, field(r.body(), "message"));
	}

	/** 목록 응답 {"data":[...]} 에서 data 가 빈 배열인지 보려고 "[]" 또는 "[...]" 앞부분만 */
	private static String field2(String json) {
		int i = json.indexOf("\"data\":");
		String rest = json.substring(i + 7).trim();
		return rest.startsWith("[]") ? "[]" : "[...]";
	}

	private static List<String> ruleCount() throws SQLException {
		return rows("select count(*) from recurring_shipments");
	}

	@Test
	void 우선_기사는_원본_운송의_기사나_우리_회사_소속_기사만_정할_수_있다() throws Exception {
		String token = login("hwaju@test.com");
		long choi = driverId("choi@test.com");
		long kim = driverId("kim@test.com");
		List<String> before = ruleCount();
		String notAllowed = "우선 배정할 수 있는 기사가 아닙니다.";

		// 새로 복사한 요청은 아무도 맡지 않았고, 두 기사 모두 이화주물산 소속이 아님
		// ([시드①] 은 다른 테스트가 배차를 만들 수 있어서 복사본을 씀)
		long fresh = freshTemplateId();
		assertBad(create(token, fresh, "[\"MON\"]", "09:00", today.plusDays(1), today.plusDays(30), null, choi, true), notAllowed);
		// [시드②] 를 맡은 기사는 최직영 → 김지입은 안 됨
		assertBad(create(token, seed2TemplateId(), "[\"MON\"]", "09:00", today.plusDays(1), today.plusDays(30), null, kim, true), notAllowed);
		assertEquals(before, ruleCount(), "검사에 걸리면 아무것도 안 만들어짐");

		// 수정으로 바꾸려 해도 같음
		Res ok = create(token, fresh, "[\"MON\"]", "09:00", today.plusDays(1), today.plusDays(30), null, null, true);
		assertEquals(201, ok.status(), ok.body());
		String id = field(ok.body(), "recurringId");
		Res changed = patch("/api/recurring/" + id, "{\"repeatDays\":[\"MON\"],\"pickupTime\":\"09:00\",\"startDate\":\""
				+ today.plusDays(1) + "\",\"endDate\":\"" + today.plusDays(30) + "\",\"preferredDriverId\":" + choi + "}", token);
		assertEquals(400, changed.status(), changed.body());
		assertEquals(notAllowed, field(changed.body(), "message"));

		// 김지입이 이화주물산 소속(ACTIVE)이 되면 원본과 상관없이 정할 수 있음
		String member = rows("insert into company_members (user_id, company_id, affiliation_type, status, requested_at, approved_at, joined_at)"
				+ " select u.user_id, c.company_id, 'DIRECT', 'ACTIVE', localtimestamp, localtimestamp, localtimestamp"
				+ " from users u, companies c where u.email = 'kim@test.com' and c.business_number = '4567890121'"
				+ " returning company_member_id").get(0);
		try {
			Res own = create(token, fresh, "[\"MON\"]", "09:00", today.plusDays(1), today.plusDays(30), null, kim, true);
			assertEquals(201, own.status(), own.body());
			assertEquals(String.valueOf(kim), field(own.body(), "preferredDriverId"));
		} finally {
			rows("update recurring_shipments set preferred_driver_id = null where preferred_driver_id = " + kim + " returning 1");
			rows("delete from company_members where company_member_id = " + member + " returning 1");
		}
	}

	private static long driverId(String email) throws SQLException {
		return Long.parseLong(rows("select d.driver_id from drivers d join users u on u.user_id = d.user_id"
				+ " where u.email = '" + email + "'").get(0));
	}

	/** [시드①] 행을 그대로 복사한 hwaju 의 새 요청 (배차 · 지원 없음). 공개 목록에 안 끼게 CANCELLED (P5TestBase 틀 복사본과 같음) */
	private static long freshTemplateId() throws SQLException {
		String cols = String.join(", ", rows("select column_name from information_schema.columns"
				+ " where table_name = 'shipments' and column_name <> 'shipment_id' order by ordinal_position"));
		String id = rows("insert into shipments (" + cols + ") select " + cols
				+ " from shipments where title like '[시드①]%' order by shipment_id limit 1 returning shipment_id").get(0);
		rows("update shipments set title = '[P5R 틀 복사본]', status = 'CANCELLED' where shipment_id = " + id + " returning 1");
		return Long.parseLong(id);
	}

	/** 시드 ② 최직영이 맡은(ACCEPTED) 요청 (hwaju) */
	private static long seed2TemplateId() throws SQLException {
		return Long.parseLong(rows("select shipment_id from shipments where title like '[시드②]%'").get(0));
	}

	/** 시드 ① 배차 대기 요청 (hwaju) */
	private static long templateId() throws SQLException {
		return Long.parseLong(rows("select shipment_id from shipments where title like '[시드①]%'").get(0));
	}

	/** 가입만 한 다른 회사 화주 (원본 요청 · 규칙 권한 확인용) */
	private String signupCompany() throws Exception {
		String email = "p5-other-" + System.nanoTime() + "@test.com";
		Res signup = post("/api/auth/signup/company", "{\"email\":\"" + email + "\",\"password\":\"password123\","
				+ "\"name\":\"다른화주\",\"phone\":\"010-1234-5678\",\"companyName\":\"다른물산\",\"businessNumber\":\""
				+ randomBusinessNumber() + "\",\"agreeTerms\":true,\"agreePrivacy\":true}", null);
		assertEquals(201, signup.status(), signup.body());
		return login(email);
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
}
