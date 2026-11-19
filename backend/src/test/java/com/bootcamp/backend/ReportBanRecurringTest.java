package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.LocalDate;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.bootcamp.backend.user.service.OpenWorkService;
import com.bootcamp.backend.user.service.OpenWorkService.Blocker;

/**
 * 3차 C1 ④ 영구 정지 · 탈퇴가 같이 쓰는 정리(OpenWorkService)의 정기 배송 부분: 내 정기 규칙이 모두 종료되어
 * 새 요청이 더 만들어지지 않음. 정기 규칙은 P5 테스트 도우미로 준비.
 */
class ReportBanRecurringTest extends P5TestBase {

	@Autowired
	private OpenWorkService openWorkService;

	@Test
	void 정리하면_내_정기_규칙이_모두_종료된다() throws Exception {
		String email = "c1-ban-" + System.nanoTime() + "@test.com";
		Res signup = post("/api/auth/signup/company", "{\"email\":\"" + email + "\",\"password\":\"password123\","
				+ "\"name\":\"정지대상\",\"phone\":\"010-1234-5678\",\"companyName\":\"정지대상물산\",\"businessNumber\":\""
				+ randomBusinessNumber() + "\",\"agreeTerms\":true,\"agreePrivacy\":true}", null);
		assertEquals(201, signup.status(), signup.body());
		String userId = one("select user_id from users where email = '" + email + "'");
		String companyId = one("select company_id from company_members where user_id = " + userId);
		execute("update companies set verification_status = 'APPROVED', verified_at = now() where company_id = " + companyId);
		execute("update users set phone_verified_at = now() where user_id = " + userId);
		long template = templateWithStopsAndItems(userId, companyId);

		LocalDate d = today.plusDays(2);
		String rule = createRule(login(email), template, "[\"" + dow(d) + "\"]", "09:00", today.plusDays(1), today.plusDays(30), 1);
		try {
			assertEquals("ACTIVE", one("select status from recurring_shipments where recurring_id = " + rule));
			assertEquals(Blocker.NONE, openWorkService.blocker(Long.parseLong(userId)), "틀 요청은 취소 상태라 진행 중이 아님");

			openWorkService.closeOpenItems(Long.parseLong(userId));
			assertEquals("ENDED", one("select status from recurring_shipments where recurring_id = " + rule));
		} finally {
			purge(rule, template);
		}
	}
}
