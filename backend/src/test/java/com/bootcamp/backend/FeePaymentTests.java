package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.math.RoundingMode;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * fee 브랜치: 선불은 입금 확인 뒤 모집, 착불은 로그인 없는 청구 링크, 기사에게는 받을 돈(운임 - 수수료 10%)만.
 */
class FeePaymentTests extends Ver18SpringTest {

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

	private static String request(String method) {
		return """
				{
				  "title": "[fee] 결제 테스트 %s",
				  "pickupAddress": "경기 평택시 포승읍 평택항로 100", "pickupZonecode": "17711",
				  "pickupSido": "경기", "pickupSigungu": "평택시", "pickupLat": 36.9921, "pickupLng": 127.1129,
				  "pickupContactName": "박상차", "pickupContactPhone": "010-4000-0001",
				  "pickupAt": "2099-01-03T09:00:00",
				  "deliveryAddress": "서울 성동구 성수이로 50", "deliveryZonecode": "04790",
				  "deliverySido": "서울", "deliverySigungu": "성동구", "deliveryLat": 37.5446, "deliveryLng": 127.0557,
				  "deliveryContactName": "최하차", "deliveryContactPhone": "010-4000-0002",
				  "deliveryDueAt": "2099-01-03T12:00:00",
				  "cargoType": "GENERAL_GOODS", "cargoPackagingType": "PALLET", "cargoQuantity": 2, "cargoWeightKg": 500,
				  "cargoTemperature": "AMBIENT", "excludedCargoConfirmed": true,
				  "requiredVehicleType": "CARGO", "requiredTonnage": 5.0, "distanceKm": 80,
				  "paymentMethod": "%s"
				}
				""".formatted(method, method);
	}

	private static BigDecimal payout(String fare) {
		BigDecimal f = new BigDecimal(fare);
		return f.subtract(f.multiply(new BigDecimal("0.10")).setScale(0, RoundingMode.HALF_UP));
	}

	@Test
	void 선불은_입금_확인_전에는_기사에게_안_보이고_확인하면_받을_돈으로_보인다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		String admin = login("admin@test.com");

		Res created = post("/api/requests", request("PREPAID"), shipper);
		assertEquals(201, created.status(), created.body());
		String id = field(created.body(), "shipmentId");

		Res detail = get("/api/requests/" + id, shipper);
		assertTrue(detail.body().contains("\"payment\":{\"method\":\"PREPAID\""), detail.body());
		assertTrue(detail.body().contains("\"statusLabel\":\"입금 대기\""), detail.body());
		String fare = field(detail.body(), "estimatedFare");

		// 기사: 상세 404 · 지원 404 (공개 전과 같은 말)
		assertEquals(404, get("/api/requests/open/" + id, driver).status());
		assertEquals(404, post("/api/requests/" + id + "/applications", "{}", driver).status());
		// 관리자 수금 목록에 있음 (선불 탭에만, 인수증 탭에는 없음) → 입금 확인
		assertTrue(get("/api/admin/payments?status=WAITING&size=50", admin).body().contains("\"shipmentId\":" + id + ","));
		assertTrue(get("/api/admin/payments?status=WAITING&method=PREPAID&size=50", admin).body().contains("\"shipmentId\":" + id + ","));
		assertTrue(!get("/api/admin/payments?status=WAITING&method=RECEIPT&size=50", admin).body().contains("\"shipmentId\":" + id + ","));
		assertEquals(400, get("/api/admin/payments?method=CASH", admin).status());
		// 화주 목록 · 상세에도 수금 상태가 실림 ('입금 대기' 칩)
		assertTrue(detail.body().contains("\"paymentStatus\":\"WAITING\""), detail.body());
		assertEquals(403, post("/api/admin/payments/" + id + "/confirm", null, shipper).status());
		assertEquals(200, post("/api/admin/payments/" + id + "/confirm", null, admin).status());

		// 이제 기사에게 보이고, 운송비 칸은 받을 돈(운임 - 수수료)
		Res open = get("/api/requests/open/" + id, driver);
		assertEquals(200, open.status(), open.body());
		assertEquals(0, new BigDecimal(field(open.body(), "estimatedFare")).compareTo(payout(fare)), open.body());
	}

	@Test
	void 착불은_로그인_없이_청구_링크로_금액과_계좌를_본다() throws Exception {
		String shipper = login("hwaju@test.com");
		Res created = post("/api/requests", request("COD"), shipper);
		assertEquals(201, created.status(), created.body());
		String id = field(created.body(), "shipmentId");
		Res detail = get("/api/requests/" + id, shipper);
		String token = field(detail.body(), "token");
		assertTrue(token.matches("[0-9a-f]{32}"), detail.body());

		Res pub = get("/api/public/payments/" + token, null);
		assertEquals(200, pub.status(), pub.body());
		assertEquals("BEFORE_DELIVERY", field(pub.body(), "stage"));
		assertEquals(0, new BigDecimal(field(pub.body(), "amount")).compareTo(new BigDecimal(field(detail.body(), "estimatedFare"))));
		assertTrue(pub.body().contains("\"depositorHint\":\"요청" + id + "\""), pub.body());
		assertEquals(404, get("/api/public/payments/0123456789abcdef0123456789abcdef", null).status());
		assertEquals(404, get("/api/public/payments/not-a-token", null).status());
	}
}
