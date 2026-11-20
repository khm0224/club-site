package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.support.Ver18Database;
import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * D-30 기사 정산 전체 합계 (GET /api/settlements/me/summary).
 * 새 테스트 기사에게 정산 16건을 DB 에 직접 넣음 (요청 등록 API 를 안 써서 카카오 키 필요 없음). 끝나면 지움.
 *   지급 완료 8건(가장 오래됨) · 금액 확정 4 · 정산 대기 2 · 보류 1 · 취소 1(가장 최근), 지급액은 모두 10만 원
 *   → 받은 돈 80만 원(8건), 받을 돈 70만 원(7건)
 * 목록은 최신 10건씩이라 1쪽에는 지급 완료가 2건뿐 → 예전 화면처럼 "이 쪽"만 더하면 20만 원으로 틀림
 */
class SettlementSummaryTests extends Ver18SpringTest {

	private static final BigDecimal PAYOUT = new BigDecimal("100000");

	@Test
	void 쪽과_상관없이_내_정산_전체를_더한다() throws Exception {
		Driver me = newDriver();
		try {
			seedSettlements(me.driverId());

			Res summary = get("/api/settlements/me/summary", me.token());
			assertEquals(200, summary.status(), summary.body());
			String b = summary.body();
			assertAmount("800000", field(b, "paidAmount"), "받은 돈 = 지급 완료 8건 전부");
			assertEquals("8", field(b, "paidCount"));
			assertAmount("700000", field(b, "waitingAmount"), "받을 돈 = 대기 · 확정 · 보류 7건 (취소 제외)");
			assertEquals("7", field(b, "waitingCount"));
			assertEquals("2", field(b, "pendingCount"));
			assertEquals("4", field(b, "confirmedCount"));
			assertEquals("1", field(b, "onHoldCount"));
			assertEquals("1", field(b, "cancelledCount"));
			assertEquals("16", field(b, "totalCount"));

			// 예전 방식(이 쪽만 더하기)이 틀리는 이유: 1쪽 최신 10건에는 지급 완료가 2건뿐
			Res page1 = get("/api/settlements/me?page=1&size=10", me.token());
			assertEquals(200, page1.status(), page1.body());
			assertEquals(2, count(page1.body(), "\"status\":\"PAID\""), "1쪽의 지급 완료 = 2건 → 이 쪽 합계 20만 원");
			assertNotEquals(8, count(page1.body(), "\"status\":\"PAID\""), "1쪽만으로는 전체 받은 돈이 안 나옴");

			// 합계는 몇 쪽을 보든 같음 (쪽 번호를 받지 않음)
			assertEquals(b, get("/api/settlements/me/summary", me.token()).body());
		} finally {
			cleanup(me.driverId());
		}
	}

	@Test
	void 정산이_없으면_모두_0() throws Exception {
		Driver me = newDriver();
		Res r = get("/api/settlements/me/summary", me.token());
		assertEquals(200, r.status(), r.body());
		assertAmount("0", field(r.body(), "paidAmount"), "받은 돈 0");
		assertAmount("0", field(r.body(), "waitingAmount"), "받을 돈 0");
		assertEquals("0", field(r.body(), "totalCount"));
	}

	@Test
	void 다른_기사_정산은_섞이지_않는다() throws Exception {
		Driver me = newDriver();
		Driver other = newDriver();
		try {
			seedSettlements(other.driverId());
			Res r = get("/api/settlements/me/summary", me.token());
			assertEquals(200, r.status(), r.body());
			assertEquals("0", field(r.body(), "totalCount"), "남의 정산 16건은 안 보임");
		} finally {
			cleanup(other.driverId());
		}
	}

	@Test
	void 기사만_볼_수_있다() throws Exception {
		assertEquals(401, get("/api/settlements/me/summary", null).status(), "로그인 안 하면 401");
		assertEquals(403, get("/api/settlements/me/summary", login("hwaju@test.com")).status(), "화주는 403");
	}

	// ===== 도우미 =====

	private record Driver(long userId, long driverId, String token) {
	}

	private Driver newDriver() throws Exception {
		String email = "d30-" + System.nanoTime() + "@test.com";
		Res r = post("/api/auth/signup/driver", "{\"email\":\"" + email + "\",\"password\":\"password123\","
				+ "\"name\":\"정산기사\",\"licenseNumber\":\"30-" + System.nanoTime() % 1_000_000
				+ "\",\"agreeTerms\":true,\"agreePrivacy\":true}", null);
		assertEquals(201, r.status(), r.body());
		String token = login(email);
		long userId = Long.parseLong(one("select user_id from users where lower(email) = lower('" + email + "')"));
		long driverId = Long.parseLong(one("select driver_id from drivers where user_id = " + userId));
		return new Driver(userId, driverId, token);
	}

	/**
	 * 정산 16건. 정산 1건마다 배차 1건이 필요 (외래키) → 시드 요청 하나에 "취소된 배차"를 16개 붙임
	 * (취소 배차는 "요청당 진행 배차 1개" 규칙에 안 걸림). 오래된 것부터: 지급 8 → 확정 4 → 대기 2 → 보류 1 → 취소 1
	 */
	private static void seedSettlements(long driverId) throws SQLException {
		String shipmentId = one("select min(shipment_id) from shipments");
		String vehicleId = one("select min(vehicle_id) from vehicles");
		String byUser = one("select user_id from drivers where driver_id = " + driverId);
		List<String> statuses = new ArrayList<>();
		for (int i = 0; i < 8; i++) statuses.add("PAID");
		for (int i = 0; i < 4; i++) statuses.add("CONFIRMED");
		for (int i = 0; i < 2; i++) statuses.add("PENDING");
		statuses.add("ON_HOLD");
		statuses.add("CANCELLED");
		try (Connection c = Ver18Database.get().getPostgresDatabase().getConnection(); var st = c.createStatement()) {
			for (int i = 0; i < statuses.size(); i++) {
				String status = statuses.get(i);
				String at = "timestamp '2026-01-01 09:00' + interval '" + i + " hour'";
				String assignmentId;
				try (var rs = st.executeQuery("insert into shipment_assignments (shipment_id, driver_id, vehicle_id,"
						+ " assigned_by_user_id, status, assigned_at, ended_at, cancellation_reason) values ("
						+ shipmentId + ", " + driverId + ", " + vehicleId + ", " + byUser + ", 'CANCELLED', " + at + ", "
						+ at + ", 'D-30 합계 테스트') returning shipment_assignment_id")) {
					rs.next();
					assignmentId = rs.getString(1);
				}
				boolean confirmed = status.equals("CONFIRMED") || status.equals("PAID");
				st.execute("insert into settlements (shipment_assignment_id, shipment_id, driver_id, fare_amount,"
						+ " commission_rate, commission_amount, driver_payout_amount, status, confirmed_at, paid_at,"
						+ " hold_reason, cancel_reason, created_at) values (" + assignmentId + ", " + shipmentId + ", "
						+ driverId + ", 110000, 0.1000, 10000, " + PAYOUT + ", '" + status + "', "
						+ (confirmed ? at : "null") + ", " + (status.equals("PAID") ? at : "null") + ", "
						+ (status.equals("ON_HOLD") ? "'테스트 보류'" : "null") + ", "
						+ (status.equals("CANCELLED") ? "'테스트 취소'" : "null") + ", " + at + ")");
			}
		}
	}

	/** 다른 테스트에 영향이 없게 넣은 정산 · 배차를 지움 */
	private static void cleanup(long driverId) throws SQLException {
		try (Connection c = Ver18Database.get().getPostgresDatabase().getConnection(); var st = c.createStatement()) {
			st.execute("delete from settlements where driver_id = " + driverId);
			st.execute("delete from shipment_assignments where driver_id = " + driverId
					+ " and cancellation_reason = 'D-30 합계 테스트'");
		}
	}

	private static void assertAmount(String expected, String actual, String message) {
		assertEquals(0, new BigDecimal(expected).compareTo(new BigDecimal(actual)), message + ": " + actual);
	}

	private static String one(String sql) throws SQLException {
		try (Connection c = Ver18Database.get().getPostgresDatabase().getConnection();
				var rs = c.createStatement().executeQuery(sql)) {
			rs.next();
			return rs.getString(1);
		}
	}
}
