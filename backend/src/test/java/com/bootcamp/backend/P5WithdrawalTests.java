package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDate;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.bootcamp.backend.recurring.service.RecurringGenerationService;

/**
 * 회원 탈퇴(P1-5 S6)와 정기 배송(P5)의 연결. 시드 기사를 탈퇴시키면 다른 테스트가 깨지므로 새로 가입한 계정으로 확인.
 * 요청 · 규칙 정리 도우미는 P5TestBase
 */
class P5WithdrawalTests extends P5TestBase {

	@Autowired
	private RecurringGenerationService generation;

	@Test
	void 화주가_탈퇴하면_내_정기_규칙이_모두_종료되고_요청이_더_만들어지지_않는다() throws Exception {
		// 인증이 끝난 회사 화주 (회사 인증이 있어야 규칙을 만들 수 있음)
		String email = "p5-wd-shipper-" + System.nanoTime() + "@test.com";
		Res signup = post("/api/auth/signup/company", "{\"email\":\"" + email + "\",\"password\":\"password123\","
				+ "\"name\":\"탈퇴화주\",\"phone\":\"010-1234-5678\",\"companyName\":\"탈퇴물산\",\"businessNumber\":\""
				+ randomBusinessNumber() + "\",\"agreeTerms\":true,\"agreePrivacy\":true}", null);
		assertEquals(201, signup.status(), signup.body());
		String userId = one("select user_id from users where email = '" + email + "'");
		String companyId = one("select company_id from company_members where user_id = " + userId);
		execute("update companies set verification_status = 'APPROVED', verified_at = now() where company_id = " + companyId);
		// 실제 흐름처럼 본인인증도 끝난 상태 (회사 인증은 본인인증 뒤에만 가능, 풀리면 규칙 · 요청이 막힘)
		execute("update users set phone_verified_at = now() where user_id = " + userId);
		long template = templateWithStopsAndItems(userId, companyId); // 취소 상태라 탈퇴를 막지 않음

		LocalDate d = today.plusDays(2);
		String token = login(email);
		String active = createRule(token, template, "[\"" + dow(d) + "\"]", "09:00", today.plusDays(1), today.plusDays(30), 1);
		String paused = createRule(token, template, "[\"" + dow(d) + "\"]", "10:00", today.plusDays(1), today.plusDays(30), 1);
		assertEquals(200, post("/api/recurring/" + paused + "/pause", null, token).status());
		try {
			Res out = post("/api/users/me/withdraw", "{\"password\":\"password123\"}", token);
			assertEquals(200, out.status(), out.body());

			assertEquals("ENDED|ENDED", one("select string_agg(status, '|' order by recurring_id) from recurring_shipments where recurring_id in ("
					+ active + ", " + paused + ")"), "운행 중 · 일시 중지 규칙 모두 종료");
			generation.generate(d);
			assertEquals("0", one("select count(*) from recurring_shipment_runs where recurring_id in (" + active + ", " + paused + ")"),
					"종료된 규칙은 요청을 만들지 않음");
		} finally {
			execute("delete from recurring_shipments where recurring_id = " + paused); // 틀을 참조하므로 틀보다 먼저
			purge(active, template);
		}
	}

	@Test
	void 기사가_탈퇴하면_받은_대기_제안이_닫혀_요청이_다시_공개되고_우선_기사_지정도_풀린다() throws Exception {
		LocalDate d = today.plusDays(2);
		long template = templateWithStopsAndItems(null, null);
		String rule = createRule(login("hwaju@test.com"), template, "[\"" + dow(d) + "\"]", "09:00", today.plusDays(1), today.plusDays(30), 1);
		try {
			generation.generate(d);
			String shipment = one("select shipment_id from shipments where recurring_id = " + rule);

			// 새로 가입한 기사에게 우선 기사 지정 + 대기 제안이 걸린 상태 (자격 검사를 통과하는 기사를 만드는 것은 번거로워 직접 넣음)
			String email = "p5-wd-driver-" + System.nanoTime() + "@test.com";
			Res signup = post("/api/auth/signup/driver", "{\"email\":\"" + email + "\",\"password\":\"password123\","
					+ "\"name\":\"탈퇴기사\",\"licenseNumber\":\"11-" + System.nanoTime() % 1_000_000
					+ "\",\"agreeTerms\":true,\"agreePrivacy\":true}", null);
			assertEquals(201, signup.status(), signup.body());
			String driverId = one("select d.driver_id from drivers d join users u on u.user_id = d.user_id where u.email = '" + email + "'");
			execute("update recurring_shipments set preferred_driver_id = " + driverId + " where recurring_id = " + rule);
			String offer = one("insert into recurring_shipment_offers (shipment_id, driver_id, offered_at, expires_at, status)"
					+ " values (" + shipment + ", " + driverId + ", now(), now() + interval '10 hours', 'PENDING') returning offer_id");
			assertTrue(!listed(get("/api/requests/open?size=50", login("kim@test.com")).body(), shipment), "제안 중이라 공개 목록에서 빠져 있음");

			Res out = post("/api/users/me/withdraw", "{\"password\":\"password123\"}", login(email));
			assertEquals(200, out.status(), out.body());

			assertEquals("CANCELLED|true|true", one("select status || '|' || (closed_at is not null) || '|' || (responded_at is null)"
					+ " from recurring_shipment_offers where offer_id = " + offer), "대기 제안이 취소로 닫힘");
			assertEquals("true", one("select (preferred_driver_id is null)::text from recurring_shipments where recurring_id = " + rule),
					"우선 기사 지정이 풀림");
			assertTrue(listed(get("/api/requests/open?size=50", login("kim@test.com")).body(), shipment), "요청이 다시 일반 공개");
		} finally {
			purge(rule, template);
		}
	}

	private static boolean listed(String json, String shipmentId) {
		return Pattern.compile("\"shipmentId\":" + shipmentId + "[,}]").matcher(json).find();
	}
}
