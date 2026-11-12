package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * P6-3 평가: 완료 전 거절 → 완료 확인 → 화주 → 기사, 기사 → 화주 각 1번 (두 번째는 409),
 * 별점 범위 밖 400, 당사자가 아니면 403, 요약(평균 · 개수), 지원자 목록에 기사 평균.
 */
class P6RatingTests extends Ver18SpringTest {

	private static final String REQUEST = """
			{
			  "title": "[P6] 평가 테스트",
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
			  "paymentMethod": "RECEIPT"
			}
			""";

	@Test
	void 완료된_운송에서_서로_한_번씩_평가한다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");

		String shipmentId = field(post("/api/requests", REQUEST, shipper).body(), "shipmentId");
		Res apply = post("/api/requests/" + shipmentId + "/applications", "{}", driver);
		assertEquals(201, apply.status(), apply.body());

		// 지원자 목록에 기사 평균 점수 칸이 있음
		Res applicants = get("/api/requests/" + shipmentId + "/applications", shipper);
		assertEquals(200, applicants.status(), applicants.body());
		assertTrue(applicants.body().contains("\"ratingCount\""), applicants.body());

		String a = field(post("/api/applications/" + field(apply.body(), "shipmentApplicationId") + "/select", "{}",
				shipper).body(), "shipmentAssignmentId");
		assertEquals(200, post("/api/assignments/" + a + "/accept", null, driver).status());
		assertEquals(200, post("/api/assignments/" + a + "/depart", null, driver).status());
		assertEquals(200, post("/api/assignments/" + a + "/pickup", null, driver).status());
		assertEquals(200, post("/api/assignments/" + a + "/complete", "{\"receiverName\":\"최하차\"}", driver).status());

		// 화주 완료 확인 전엔 평가 불가
		assertEquals(409, post("/api/requests/" + shipmentId + "/rating", "{\"score\":5}", shipper).status());
		assertEquals("false", field(get("/api/requests/" + shipmentId + "/rating", shipper).body(), "canRate"));
		assertEquals(200, post("/api/requests/" + shipmentId + "/confirm", null, shipper).status());
		assertEquals("true", field(get("/api/requests/" + shipmentId + "/rating", shipper).body(), "canRate"));

		// 별점 범위 밖 400
		assertEquals(400, post("/api/requests/" + shipmentId + "/rating", "{\"score\":6}", shipper).status());
		assertEquals(400, post("/api/requests/" + shipmentId + "/rating", "{}", shipper).status());

		// 화주 → 기사 (1번만)
		Res toDriver = post("/api/requests/" + shipmentId + "/rating", "{\"score\":5,\"comment\":\"친절하고 빨라요\"}", shipper);
		assertEquals(201, toDriver.status(), toDriver.body());
		assertEquals(409, post("/api/requests/" + shipmentId + "/rating", "{\"score\":1}", shipper).status());
		assertEquals("false", field(get("/api/requests/" + shipmentId + "/rating", shipper).body(), "canRate"));

		// 기사 → 화주 (1번만), 다른 기사는 403
		assertEquals(403, post("/api/assignments/" + a + "/rating", "{\"score\":3}", login("kim@test.com")).status());
		Res toShipper = post("/api/assignments/" + a + "/rating", "{\"score\":4}", driver);
		assertEquals(201, toShipper.status(), toShipper.body());
		assertEquals(409, post("/api/assignments/" + a + "/rating", "{\"score\":4}", driver).status());
		// 기사 쪽 상태: 내가 남긴 4점 + 화주가 남긴 5점
		Res driverStatus = get("/api/assignments/" + a + "/rating", driver);
		assertTrue(driverStatus.body().contains("\"score\":4"), driverStatus.body());
		assertTrue(driverStatus.body().contains("친절하고 빨라요"), driverStatus.body());

		// 요약: 기사가 받은 평가 1개 이상, 평균 있음
		String driverUserId = field(get("/api/users/me", driver).body(), "userId");
		Res summary = get("/api/users/" + driverUserId + "/ratings/summary", shipper);
		assertEquals(200, summary.status(), summary.body());
		assertTrue(Integer.parseInt(field(summary.body(), "count")) >= 1, summary.body());
		assertTrue(summary.body().contains("친절하고 빨라요"), summary.body());
	}
}
