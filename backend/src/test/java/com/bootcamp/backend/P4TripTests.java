package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.support.Ver18Database;
import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * P4-4 운행 단계: 출발 → 최초 상차지 → 경유지(DROPOFF) → 최종 하차지 → 화주 완료 확인.
 * 순서 건너뛰기 거절, 하차 지점 인수자 필수, 계획과 다른 양은 메모 필수, 화물 작업 기록.
 */
class P4TripTests extends Ver18SpringTest {

	private static final String REQUEST = """
			{
			  "title": "[P4] 경유 운행 테스트",
			  "pickupAddress": "경기 평택시 포승읍 평택항로 100", "pickupZonecode": "17711",
			  "pickupSido": "경기", "pickupSigungu": "평택시", "pickupLat": 36.9921, "pickupLng": 127.1129,
			  "pickupContactName": "박상차", "pickupContactPhone": "010-4000-0001",
			  "pickupAt": "2099-01-01T09:00:00",
			  "deliveryAddress": "서울 성동구 성수이로 50", "deliveryZonecode": "04790",
			  "deliverySido": "서울", "deliverySigungu": "성동구", "deliveryLat": 37.5446, "deliveryLng": 127.0557,
			  "deliveryContactName": "최하차", "deliveryContactPhone": "010-4000-0002",
			  "deliveryDueAt": "2099-01-01T12:00:00",
			  "cargoType": "GENERAL_GOODS",
			  "cargoItems": [{
			    "name": "모터 부품", "quantityUnit": "PALLET", "quantity": 4, "weightKg": 800,
			    "pickupSeq": 0, "unloads": [{"stopSeq": 1, "quantity": 2}]
			  }],
			  "cargoTemperature": "AMBIENT", "excludedCargoConfirmed": true,
			  "requiredVehicleType": "CARGO", "requiredTonnage": 5.0, "distanceKm": 80,
			  "paymentMethod": "RECEIPT",
			  "stops": [{
			    "address": "경기 수원시 영통구 광교로 145", "zonecode": "16229", "sido": "경기",
			    "sigungu": "수원시 영통구", "lat": 37.2954, "lng": 127.0461,
			    "contactName": "김경유", "contactPhone": "010-4000-0003", "scheduledAt": "2099-01-01T10:00:00"
			  }]
			}
			""";

	@Test
	void 경유지_운행을_순서대로_마치고_화주가_완료_확인한다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");

		Res created = post("/api/requests", REQUEST, shipper);
		assertEquals(201, created.status(), created.body());
		String shipmentId = field(created.body(), "shipmentId");

		Res apply = post("/api/requests/" + shipmentId + "/applications", "{}", driver);
		assertEquals(201, apply.status(), apply.body());
		Res select = post("/api/applications/" + field(apply.body(), "shipmentApplicationId") + "/select", "{}", shipper);
		assertEquals(200, select.status(), select.body());
		String a = field(select.body(), "shipmentAssignmentId");
		assertEquals(200, post("/api/assignments/" + a + "/accept", null, driver).status());

		// 출발 전에는 지점 행이 없음
		assertEquals(0, ids(get("/api/assignments/" + a + "/visits", driver).body()).size());
		assertEquals("DEPARTED", field(post("/api/assignments/" + a + "/depart", null, driver).body(), "assignmentStatus"));

		Res visits = get("/api/assignments/" + a + "/visits", driver);
		assertEquals(200, visits.status(), visits.body());
		List<String> v = ids(visits.body());
		assertEquals(3, v.size(), "최초 상차지 + 경유지 1 + 최종 하차지: " + visits.body());
		String pickup = v.get(0), stop = v.get(1), delivery = v.get(2);

		// 순서 건너뛰기 거절
		assertEquals(409, post(path(a, delivery, "arrive"), null, driver).status());
		// 도착 전 완료 거절
		assertEquals(409, post(path(a, pickup, "complete"), null, driver).status());

		assertEquals(200, post(path(a, pickup, "arrive"), null, driver).status());
		Res picked = post(path(a, pickup, "complete"), null, driver);
		assertEquals(200, picked.status(), picked.body());
		assertEquals("PICKED_UP", field(picked.body(), "assignmentStatus"));

		// 경유지 하차: 인수자 필수
		assertEquals(200, post(path(a, stop, "arrive"), null, driver).status());
		assertEquals(400, post(path(a, stop, "complete"), "{}", driver).status());
		// 계획(2팔레트)과 다른 양인데 메모가 없으면 거절
		String cargoItemId = firstCargoItemId(get("/api/assignments/" + a + "/visits", driver).body(), stop);
		String less = "{\"receiverName\":\"김경유\",\"operations\":[{\"cargoItemId\":" + cargoItemId
				+ ",\"operationType\":\"UNLOAD\",\"weightKg\":200,\"quantity\":1}]}";
		assertEquals(400, post(path(a, stop, "complete"), less, driver).status());
		Res stopDone = post(path(a, stop, "complete"),
				less.replace("\"receiverName\"", "\"memo\":\"1팔레트 파손으로 반품\",\"receiverName\""), driver);
		assertEquals(200, stopDone.status(), stopDone.body());

		// 화주 완료 확인은 하차 전엔 거절
		assertEquals(409, post("/api/requests/" + shipmentId + "/confirm", null, shipper).status());

		assertEquals(200, post(path(a, delivery, "arrive"), null, driver).status());
		assertEquals(400, post(path(a, delivery, "complete"), "{}", driver).status());
		Res delivered = post(path(a, delivery, "complete"), "{\"receiverName\":\"최하차\"}", driver);
		assertEquals("DELIVERED", field(delivered.body(), "assignmentStatus"));

		// 화주: 지점 진행 보기 → 완료 확인
		Res shipperVisits = get("/api/requests/" + shipmentId + "/visits", shipper);
		assertEquals(200, shipperVisits.status(), shipperVisits.body());
		assertEquals(3, ids(shipperVisits.body()).size());
		assertTrue(shipperVisits.body().contains("\"receiverName\":\"최하차\""), shipperVisits.body());
		assertEquals(403, get("/api/requests/" + shipmentId + "/visits", login("park@test.com")).status());

		Res confirmed = post("/api/requests/" + shipmentId + "/confirm", null, shipper);
		assertEquals(200, confirmed.status(), confirmed.body());
		assertEquals("COMPLETED", field(confirmed.body(), "assignmentStatus"));
		assertEquals(409, post("/api/requests/" + shipmentId + "/confirm", null, shipper).status());

		// 화물 작업: 항목이 2개(경유지로 갈 2팔레트 · 도착지로 갈 2팔레트)라 출발지 상차 2 + 경유지 하차 1 + 도착지 하차 1
		try (var c = Ver18Database.get().getPostgresDatabase().getConnection();
				var st = c.prepareStatement("select operation_type || ':' || quantity from shipment_cargo_operations"
						+ " where shipment_id = ? order by cargo_operation_id")) {
			st.setLong(1, Long.parseLong(shipmentId));
			var rs = st.executeQuery();
			List<String> rows = new ArrayList<>();
			while (rs.next()) {
				rows.add(rs.getString(1));
			}
			assertEquals(List.of("LOAD:2", "LOAD:2", "UNLOAD:1", "UNLOAD:2"), rows);
			assertTrue(rows.contains("UNLOAD:1"), "경유지에서 실제로 내린 양: " + rows);
		}
	}

	private static String path(String assignmentId, String executionId, String action) {
		return "/api/assignments/" + assignmentId + "/visits/" + executionId + "/" + action;
	}

	private static List<String> ids(String json) {
		List<String> out = new ArrayList<>();
		Matcher m = Pattern.compile("\"executionId\":(\\d+)").matcher(json);
		while (m.find()) {
			out.add(m.group(1));
		}
		return out;
	}

	/** 그 지점(executionId) 뒤에 처음 나오는 cargoItemId */
	private static String firstCargoItemId(String json, String executionId) {
		String part = json.substring(json.indexOf("\"executionId\":" + executionId));
		Matcher m = Pattern.compile("\"cargoItemId\":(\\d+)").matcher(part);
		assertTrue(m.find(), "경유지 화물 계획이 있어야 함: " + part);
		return m.group(1);
	}
}
