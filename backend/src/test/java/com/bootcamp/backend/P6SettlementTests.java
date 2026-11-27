package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.support.Ver18Database;
import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * P6-1 정산: 화주 완료 확인 → 정산 1건(PENDING, 운임 = 수수료 10% + 기사 지급액)
 * → 관리자 확정 · 지급 (확정 전 지급 거절, 확정 후 금액 수정 거절, 사유 없는 보류 거절) → 기사 SETTLEMENT_PAID 알림.
 */
class P6SettlementTests extends Ver18SpringTest {

	// 요청 등록이 카카오 길찾기를 부르므로 가짜로 바꿔 끼움 (ReportTestBase 와 같은 방식, 실제 API 호출 없음)
	@org.springframework.test.context.bean.override.mockito.MockitoBean
	com.bootcamp.backend.request.service.RoadRouteService roads;

	@org.junit.jupiter.api.BeforeEach
	void mockRoadProvider() {
		org.mockito.Mockito.when(roads.fromAddresses(org.mockito.ArgumentMatchers.anyList(), org.mockito.ArgumentMatchers.anyBoolean()))
				.thenAnswer(inv -> {
					java.util.List<String> addresses = inv.getArgument(0);
					var points = addresses.stream()
							.map(a -> new com.bootcamp.backend.request.service.RoadRouteService.Point(37.5 + addresses.indexOf(a) * 0.01, 127))
							.toList();
					return new com.bootcamp.backend.request.service.RoadRouteService.AddressRoute(
							new com.bootcamp.backend.request.service.RoadRouteService.Distance(80000L, java.util.List.of(80000L)), points);
				});
	}

	private static final String REQUEST = """
			{
			  "title": "[P6] 정산 테스트",
			  "pickupAddress": "경기 평택시 포승읍 평택항로 100", "pickupZonecode": "17711",
			  "pickupSido": "경기", "pickupSigungu": "평택시", "pickupLat": 36.9921, "pickupLng": 127.1129,
			  "pickupContactName": "박상차", "pickupContactPhone": "010-4000-0001",
			  "pickupAt": "2099-01-02T09:00:00",
			  "deliveryAddress": "서울 성동구 성수이로 50", "deliveryZonecode": "04790",
			  "deliverySido": "서울", "deliverySigungu": "성동구", "deliveryLat": 37.5446, "deliveryLng": 127.0557,
			  "deliveryContactName": "최하차", "deliveryContactPhone": "010-4000-0002",
			  "deliveryDueAt": "2099-01-02T12:00:00",
			  "cargoType": "GENERAL_GOODS", "cargoPackagingType": "PALLET", "cargoQuantity": 2, "cargoWeightKg": 500,
			  "cargoTemperature": "AMBIENT", "excludedCargoConfirmed": true,
			  "requiredVehicleType": "CARGO", "requiredTonnage": 5.0, "distanceKm": 80,
			  "paymentMethod": "RECEIPT"
			}
			""";

	@Test
	void 완료_확인하면_정산이_생기고_관리자가_확정_지급한다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		String admin = login("admin@test.com");

		Res created = post("/api/requests", REQUEST, shipper);
		assertEquals(201, created.status(), created.body());
		String shipmentId = field(created.body(), "shipmentId");
		Res apply = post("/api/requests/" + shipmentId + "/applications", "{}", driver);
		assertEquals(201, apply.status(), apply.body());
		Res select = post("/api/applications/" + field(apply.body(), "shipmentApplicationId") + "/select", "{}", shipper);
		String a = field(select.body(), "shipmentAssignmentId");
		assertEquals(200, post("/api/assignments/" + a + "/accept", null, driver).status());
		assertEquals(200, post("/api/assignments/" + a + "/depart", null, driver).status());
		assertEquals(200, post("/api/assignments/" + a + "/pickup", null, driver).status());
		assertEquals(200, post("/api/assignments/" + a + "/complete", "{\"receiverName\":\"최하차\"}", driver).status());

		// 완료 확인 전엔 정산 없음
		assertEquals(0, count(get("/api/settlements/me?size=50", driver).body(), "\"shipmentId\":" + shipmentId + ","));
		assertEquals(200, post("/api/requests/" + shipmentId + "/confirm", null, shipper).status());

		// 기사: 내 정산에 1건 (PENDING), 수수료 10%, 운임 = 수수료 + 지급액
		Res mine = get("/api/settlements/me?size=50", driver);
		assertEquals(200, mine.status(), mine.body());
		assertTrue(mine.body().contains("\"shipmentId\":" + shipmentId + ","), mine.body());
		// fee 브랜치: 기사에게는 받을 돈만 (운임 · 수수료 비움)
		assertTrue(mine.body().contains("\"fareAmount\":null"), mine.body());
		String settlementId;
		try (var c = Ver18Database.get().getPostgresDatabase().getConnection();
				var st = c.prepareStatement("select settlement_id, fare_amount, commission_rate, commission_amount,"
						+ " driver_payout_amount, status from settlements where shipment_id = ?")) {
			st.setLong(1, Long.parseLong(shipmentId));
			var rs = st.executeQuery();
			assertTrue(rs.next(), "정산 1건이 있어야 함");
			settlementId = rs.getString(1);
			assertEquals(0, rs.getBigDecimal(3).compareTo(new java.math.BigDecimal("0.10")));
			assertEquals(0, rs.getBigDecimal(2).compareTo(rs.getBigDecimal(4).add(rs.getBigDecimal(5))));
			assertEquals("PENDING", rs.getString(6));
		}

		// 권한: 화주 · 기사는 관리자 API 불가, 관리자만
		assertEquals(403, get("/api/admin/settlements", driver).status());
		assertEquals(403, get("/api/admin/settlements", shipper).status());
		assertEquals(403, get("/api/settlements/me", shipper).status());
		Res list = get("/api/admin/settlements?status=PENDING&size=50", admin);
		assertEquals(200, list.status(), list.body());
		assertTrue(list.body().contains("\"settlementId\":" + settlementId + ","), list.body());

		String base = "/api/admin/settlements/" + settlementId;
		// 확정 전 지급 거절
		assertEquals(409, post(base + "/pay", null, admin).status());
		// 확정 전 금액 수정: 수수료 · 지급액 다시 계산 (123,455원 × 10% = 12,345.5 → 12,346 반올림)
		Res fare = post(base + "/fare", "{\"fareAmount\":123455}", admin);
		assertEquals(200, fare.status(), fare.body());
		assertTrue(fare.body().contains("\"commissionAmount\":12346"), fare.body());
		assertTrue(fare.body().contains("\"driverPayoutAmount\":111109"), fare.body());
		// 사유 없는 보류 거절
		assertEquals(400, post(base + "/hold", "{}", admin).status());

		assertEquals("CONFIRMED", field(post(base + "/confirm", null, admin).body(), "status"));
		// 확정 뒤 금액 수정 거절
		assertEquals(409, post(base + "/fare", "{\"fareAmount\":1}", admin).status());

		// fee 브랜치: 화주 입금 확인 전에는 지급 거절 → 수금에서 입금 확인 뒤 지급
		assertEquals(409, post(base + "/pay", null, admin).status());
		assertEquals(200, post("/api/admin/payments/" + shipmentId + "/confirm", null, admin).status());
		Res paid = post(base + "/pay", null, admin);
		assertEquals("PAID", field(paid.body(), "status"), paid.body());
		assertEquals(409, post(base + "/cancel", "{\"reason\":\"지급 뒤 취소\"}", admin).status());

		// 기사에게 SETTLEMENT_PAID 알림
		try (var c = Ver18Database.get().getPostgresDatabase().getConnection();
				var st = c.prepareStatement("select count(*) from notifications n join users u on u.user_id = n.user_id"
						+ " where u.email = 'choi@test.com' and n.type = 'SETTLEMENT_PAID' and n.shipment_id = ?")) {
			st.setLong(1, Long.parseLong(shipmentId));
			var rs = st.executeQuery();
			rs.next();
			assertEquals(1, rs.getInt(1));
		}
	}

	@Test
	void 관리자_표시를_DB에서_내리면_옛_토큰으로_정산을_못_보고_로그아웃되지도_않는다() throws Exception {
		String admin = login("admin@test.com"); // 관리자일 때 받은 토큰
		assertEquals(200, get("/api/admin/settlements", admin).status());
		try {
			setAdmin(false);
			Res list = get("/api/admin/settlements", admin);
			assertEquals(403, list.status(), list.body());
			assertEquals(403, post("/api/admin/settlements/1/confirm", null, admin).status());
			assertEquals(403, post("/api/admin/settlements/1/pay", null, admin).status());
			// 토큰 버전은 그대로 → 로그인은 유지
			Res me = get("/api/users/me", admin);
			assertEquals(200, me.status(), me.body());
		} finally {
			setAdmin(true);
		}
		// 다시 관리자로 올리면 같은 토큰으로 바로 쓸 수 있음 (다시 로그인할 필요 없음)
		assertEquals(200, get("/api/admin/settlements", admin).status());
	}

	private static void setAdmin(boolean admin) throws java.sql.SQLException {
		try (var c = Ver18Database.get().getPostgresDatabase().getConnection();
				var st = c.prepareStatement("update users set is_platform_admin = ? where email = 'admin@test.com'")) {
			st.setBoolean(1, admin);
			st.executeUpdate();
		}
	}
}
