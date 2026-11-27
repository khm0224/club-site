package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.support.Ver18SpringTest;

/** 관리자 통계: SQL 이 실제 DB(ver18)에서 돌고, 관리자만 볼 수 있다 */
class AdminStatsTests extends Ver18SpringTest {

	@Test
	void 관리자만_통계를_본다() throws Exception {
		Res ok = get("/api/admin/stats?days=7", login("admin@test.com"));
		assertEquals(200, ok.status(), ok.body());
		assertEquals(7, count(ok.body(), "\"requested\":") - 2, ok.body()); // 일별 7줄 + kpi · funnel
		assertTrue(ok.body().contains("\"paymentMethods\":"), ok.body());
		assertEquals(403, get("/api/admin/stats", login("hwaju@test.com")).status());
		assertEquals(403, get("/api/admin/stats", login("choi@test.com")).status());
	}
}
