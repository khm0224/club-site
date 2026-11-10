package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.support.Ver18Database;
import com.bootcamp.backend.support.Ver18SpringTest;

class ShipmentStopIntegrationTest extends Ver18SpringTest {

	@Test
	void 운송_요청을_등록하면_경유지가_저장된다() throws Exception {
		String token = login("hwaju@test.com");

		String request = """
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

		Res response = post("/api/requests", request, token);
		assertEquals(201, response.status(), response.body());
		long shipmentId = Long.parseLong(field(response.body(), "shipmentId"));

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
	}
}