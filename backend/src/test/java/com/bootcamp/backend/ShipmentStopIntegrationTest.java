package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import com.bootcamp.backend.support.Ver18Database;
import com.bootcamp.backend.support.Ver18SpringTest;

class ShipmentStopIntegrationTest extends Ver18SpringTest {

	private static final String REQUEST = """
			{
			  "pickupAddress": "경기 평택시 포승읍 평택항로 100",
			  "pickupZonecode": "17711",
			  "pickupSido": "경기",
			  "pickupSigungu": "평택시",
			  "pickupLat": 36.9921,
			  "pickupLng": 127.1129,
			  "pickupContactName": "박상차",
			  "pickupContactPhone": "010-4000-0001",
			  "pickupAt": "2099-01-01T09:00:00",
			  "deliveryAddress": "서울 성동구 성수이로 50",
			  "deliveryZonecode": "04790",
			  "deliverySido": "서울",
			  "deliverySigungu": "성동구",
			  "deliveryLat": 37.5446,
			  "deliveryLng": 127.0557,
			  "deliveryContactName": "최하차",
			  "deliveryContactPhone": "010-4000-0002",
			  "deliveryDueAt": "2099-01-01T12:00:00",
			  "cargoType": "GENERAL_GOODS",
			  "cargoPackagingType": "PALLET",
			  "cargoQuantity": 2,
			  "cargoWeightKg": 500,
			  "cargoTemperature": "AMBIENT",
			  "excludedCargoConfirmed": true,
			  "requiredVehicleType": "CARGO",
			  "requiredTonnage": 5.0,
			  "distanceKm": 80,
			  "paymentMethod": "RECEIPT",
			  "stops": [
			    {
			      "stopType": "DROPOFF",
			      "address": "경기 수원시 영통구 광교로 145",
			      "detailAddress": "3번 게이트",
			      "zonecode": "16229",
			      "sido": "경기",
			      "sigungu": "수원시 영통구",
			      "lat": 37.2954,
			      "lng": 127.0461,
			      "contactName": "김경유",
			      "contactPhone": "010-4000-0003",
			      "scheduledAt": "2099-01-01T10:00:00"
			    }
			  ]
			}
			""";

	@Test
	void 승인된_회사_화주도_본인인증이_풀리면_요청_등록_403() throws Exception {
		String token = login("hwaju@test.com");
		// 이름 · 연락처를 바꾸면 회사 승인은 그대로, 본인인증만 풀림 (P1-7). 끝나면 시드 값으로 되돌림
		setHwajuPhoneVerified(false);
		try {
			Res response = post("/api/requests", REQUEST, token);
			assertEquals(403, response.status(), response.body());
			assertEquals("이름이나 연락처가 바뀌어 본인인증을 다시 해야 운송 요청을 등록할 수 있습니다.",
					field(response.body(), "message"));
		} finally {
			setHwajuPhoneVerified(true);
		}
	}

	private static void setHwajuPhoneVerified(boolean verified) throws Exception {
		try (var connection = Ver18Database.get().getPostgresDatabase().getConnection();
				var statement = connection.prepareStatement("""
						update users set phone_verified_at = case when ? then localtimestamp - interval '19 days' end
						where email = 'hwaju@test.com'
						""")) {
			statement.setBoolean(1, verified);
			statement.executeUpdate();
		}
	}

	@ParameterizedTest
	@ValueSource(booleans = {false, true})
	void 운송_요청을_등록하면_경유지가_저장된다(boolean withCargoItems) throws Exception {
		String token = login("hwaju@test.com");

		String request = REQUEST;

		if (withCargoItems) {
			// 화물 목록에서 요약과 경유지 유형을 계산하는 등록 형식입니다.
			request = request.replace("\"cargoPackagingType\": \"PALLET\",", """
					"cargoItems": [{
					  "name": "모터 부품", "quantityUnit": "PALLET", "quantity": 4, "weightKg": 800,
					  "pickupSeq": 0, "unloads": [{"stopSeq": 1, "quantity": 2}]
					}],
					""").replace("\"cargoQuantity\": 2,", "")
					.replace("\"cargoWeightKg\": 500,", "").replace("\"stopType\": \"DROPOFF\",", "");
		}
		Res response = post("/api/requests", request, token);
		assertEquals(201, response.status(), response.body());
		long shipmentId = Long.parseLong(field(response.body(), "shipmentId"));
		// 목록은 최신 요청부터 반환합니다. 실제 저장한 경유지 수가 태그용 응답에도 반영되어야 합니다.
		Res list = get("/api/requests?size=50", token);
		assertEquals(200, list.status(), list.body());
		assertEquals(String.valueOf(shipmentId), field(list.body(), "shipmentId"));
		assertEquals("1", field(list.body(), "stopCount"));

		// 상세 화면도 저장한 경유지와 화물을 반환해야 하며 다른 화주는 조회할 수 없습니다.
		Res detail = get("/api/requests/" + shipmentId, token);
		assertEquals(200, detail.status(), detail.body());
		assertTrue(detail.body().contains("\"detailAddress\":\"3번 게이트\""), detail.body());
		assertTrue(detail.body().contains("\"contactName\":\"김경유\""), detail.body());
		assertEquals(withCargoItems ? 2 : 0, count(detail.body(), "\"cargoItemId\":"));
		assertEquals("0", field(detail.body(), "confirmedVehicleCount"));
		// 기사 공개 상세에는 경로·화물만 전달하고 담당자 개인정보는 노출하지 않습니다.
		Res publicDetail = get("/api/requests/open/" + shipmentId, login("choi@test.com"));
		assertEquals(200, publicDetail.status(), publicDetail.body());
		assertTrue(publicDetail.body().contains("3번 게이트"));
		assertEquals(withCargoItems ? 2 : 0, count(publicDetail.body(), "\"cargoItemId\":"));
		assertFalse(publicDetail.body().contains("김경유"));
		assertFalse(publicDetail.body().contains("010-4000-0003"));
		assertEquals("1", field(publicDetail.body(), "groupTotal"));
		assertEquals(403, get("/api/requests/" + shipmentId, login("park@test.com")).status());

		// 방금 등록한 운송 요청에 연결된 경유지만 조회합니다.
		try (var connection = Ver18Database.get().getPostgresDatabase().getConnection();
				var statement = connection.prepareStatement("""
						select seq, stop_type, address, detail_address, lat, lng, scheduled_at
						from shipment_stops
						where shipment_id = ?
						""")) {
			statement.setLong(1, shipmentId);

			try (var rows = statement.executeQuery()) {
				assertTrue(rows.next(), "등록한 요청의 경유지가 저장되어야 합니다.");
				assertEquals(1, rows.getInt("seq"));
				assertEquals("DROPOFF", rows.getString("stop_type"));
				assertEquals("경기 수원시 영통구 광교로 145", rows.getString("address"));
				assertEquals("3번 게이트", rows.getString("detail_address"));
				assertEquals(0, new BigDecimal("37.2954").compareTo(rows.getBigDecimal("lat")));
				assertEquals(0, new BigDecimal("127.0461").compareTo(rows.getBigDecimal("lng")));
				assertEquals(LocalDateTime.parse("2099-01-01T10:00:00"),
						rows.getObject("scheduled_at", LocalDateTime.class));
				assertFalse(rows.next(), "경유지는 한 행만 저장되어야 합니다.");
			}
		}
		if (withCargoItems) {
			try (var connection = Ver18Database.get().getPostgresDatabase().getConnection();
					var statement = connection.prepareStatement("""
							select i.quantity, i.weight_kg, i.pickup_stop_id, stop.seq, s.max_onboard_weight_kg
							from shipment_cargo_items i
							join shipments s on s.shipment_id = i.shipment_id
							left join shipment_stops stop on stop.stop_id = i.delivery_stop_id
							where i.shipment_id = ?
							order by stop.seq nulls last
							""")) {
				statement.setLong(1, shipmentId);
				try (var rows = statement.executeQuery()) {
					for (int index = 0; index < 2; index++) {
						assertTrue(rows.next());
						assertEquals(2, rows.getInt("quantity"));
						assertEquals(0, new BigDecimal("400").compareTo(rows.getBigDecimal("weight_kg")));
						assertEquals(null, rows.getObject("pickup_stop_id"));
						assertEquals(index == 0 ? 1 : null, rows.getObject("seq"));
						assertEquals(0, new BigDecimal("800").compareTo(rows.getBigDecimal("max_onboard_weight_kg")));
					}
					assertFalse(rows.next());
				}
			}
		}
	}
}
