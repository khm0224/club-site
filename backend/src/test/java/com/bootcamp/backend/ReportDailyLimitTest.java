package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.sql.Timestamp;
import java.time.LocalDateTime;

import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

/**
 * 3차 C1 ① 하루 신고 수 제한 (02_보안 SD4 ③): DB 의 신고 기록으로 셈 (서버 메모리가 아니라서 다시 켜도 유지).
 * 한도를 1건으로 낮춰서 배차 2개만으로 확인.
 */
@TestPropertySource(properties = "app.report.daily-limit=1")
class ReportDailyLimitTest extends ReportTestBase {

	private static final String TEXT = "약속한 시간에 오지 않았고 전화도 받지 않았어요";

	@Test
	void 하루_한도를_넘으면_429이고_사람마다_따로_세며_다음_날은_다시_낼_수_있다() throws Exception {
		String shipper = login("hwaju@test.com");
		String choi = login("choi@test.com");
		String kim = login("kim@test.com");
		Flow a = accepted(shipper, choi, "CARGO");
		Flow b = accepted(shipper, kim, "WING_BODY");

		assertEquals(201, post("/api/reports", report(a.assignmentId(), "NO_SHOW", TEXT, null), shipper).status());

		// 화주가 오늘 두 번째 (다른 운송) → 429, 저장 안 됨
		Res over = post("/api/reports", report(b.assignmentId(), "LATE", "많이 늦게 도착했어요 두 번째 신고입니다", null), shipper);
		assertEquals(429, over.status(), over.body());
		assertEquals("하루에 낼 수 있는 신고는 1건입니다. 내일 다시 신고해 주세요.", field(over.body(), "message"));
		assertEquals(1, jdbc.queryForObject("select count(*) from reports", Integer.class));

		// 한도는 신고한 사람마다 따로: 기사(kim)는 오늘 처음이라 가능
		assertEquals(201, post("/api/reports", report(b.assignmentId(), "PAYMENT", "운임이 약속과 달라요 확인해 주세요", null), kim).status());

		// "하루"는 서울 시각 0시부터: 어제 낸 신고는 오늘 수에 안 들어감
		jdbc.update("update reports set created_at = ? where reporter_user_id = ?",
				Timestamp.valueOf(LocalDateTime.now().minusDays(1)), userId("hwaju@test.com"));
		assertEquals(201, post("/api/reports", report(b.assignmentId(), "LATE", "많이 늦게 도착했어요 두 번째 신고입니다", null), shipper).status());

		finish(a);
		finish(b);
	}
}
