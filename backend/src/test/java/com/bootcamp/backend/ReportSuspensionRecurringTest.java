package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDate;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.bootcamp.backend.recurring.service.RecurringGenerationService;

/**
 * 3차 C1 ③ 일시 정지와 정기 배송 (02_보안 SD3 ②): 정지 중인 화주는 새 정기 규칙을 못 만들고,
 * 이미 있는 규칙의 새벽 자동 생성은 그 날짜만 건너뜀 (규칙은 그대로). 정지가 풀리면(취소) 다음 확인 때부터 이어서 만들어짐.
 */
class ReportSuspensionRecurringTest extends P5TestBase {

	@Autowired
	private RecurringGenerationService generation;

	@Test
	void 일시_정지_중인_화주는_정기_규칙을_못_만들고_자동_생성이_건너뛰며_풀리면_이어진다() throws Exception {
		// 새 회사 화주 (시드 계정은 건드리지 않음)
		String email = "c1-rec-" + System.nanoTime() + "@test.com";
		Res signup = post("/api/auth/signup/company", "{\"email\":\"" + email + "\",\"password\":\"password123\","
				+ "\"name\":\"정지화주\",\"phone\":\"010-1234-5678\",\"companyName\":\"정지검사물산\",\"businessNumber\":\""
				+ randomBusinessNumber() + "\",\"agreeTerms\":true,\"agreePrivacy\":true}", null);
		assertEquals(201, signup.status(), signup.body());
		String userId = one("select user_id from users where email = '" + email + "'");
		String companyId = one("select company_id from company_members where user_id = " + userId);
		execute("update companies set verification_status = 'APPROVED', verified_at = now() where company_id = " + companyId);
		execute("update users set phone_verified_at = now() where user_id = " + userId);
		long template = templateWithStopsAndItems(userId, companyId);

		LocalDate d1 = today.plusDays(2);
		LocalDate d2 = today.plusDays(3);
		String days = "[\"" + dow(d1) + "\",\"" + dow(d2) + "\"]";
		String token = login(email);
		String rule = createRule(token, template, days, "09:00", today.plusDays(1), today.plusDays(30), 1);
		String sanction = null;
		try {
			generation.generate(d1);
			assertEquals("1", one("select count(*) from recurring_shipment_runs where recurring_id = " + rule), "정지 전에는 만들어짐");

			// 일시 정지 (하루)
			sanction = one("insert into user_sanctions (user_id, sanction_type, reason, starts_at, ends_at, created_by_user_id, created_at)"
					+ " values (" + userId + ", 'SUSPENSION', '테스트 정지', now() - interval '1 hour', now() + interval '1 day',"
					+ " (select user_id from users where email = 'admin@test.com'), now()) returning sanction_id");

			// 새 규칙은 403 (본인에게는 사유와 끝나는 시각)
			Res again = post("/api/recurring", "{\"templateShipmentId\":" + template + ",\"repeatDays\":" + days
					+ ",\"pickupTime\":\"10:00\",\"startDate\":\"" + today.plusDays(1) + "\",\"endDate\":\"" + today.plusDays(30)
					+ "\",\"vehicleCount\":1,\"excludedCargoConfirmed\":true}", token);
			assertEquals(403, again.status(), again.body());
			String message = field(again.body(), "message");
			assertTrue(message.startsWith("일시 정지 중이라 새 정기 배송을 만들 수 없습니다.") && message.contains("테스트 정지"), message);

			// 이미 있는 규칙: 그 날짜는 만들지 않음 (규칙은 그대로 남음)
			generation.generate(d2);
			assertEquals("1", one("select count(*) from recurring_shipment_runs where recurring_id = " + rule),
					"정지 중에는 새 회차를 만들지 않음");
			assertEquals("ACTIVE", one("select status from recurring_shipments where recurring_id = " + rule), "규칙은 그대로");

			// 정지가 풀리면 (관리자가 취소) 다음 확인 때부터 이어서 만들어짐
			execute("update user_sanctions set revoked_at = now(), revoked_by_user_id = (select user_id from users where email = 'admin@test.com'),"
					+ " revoke_reason = '취소' where sanction_id = " + sanction);
			generation.generate(d2);
			assertEquals("2", one("select count(*) from recurring_shipment_runs where recurring_id = " + rule),
					"정지가 풀리면 이어서 만들어짐");
		} finally {
			execute("delete from user_sanctions where user_id = " + userId);
			purge(rule, template);
		}
	}
}
