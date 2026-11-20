package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.request.entity.CargoTemperature;
import com.bootcamp.backend.request.entity.TripType;
import com.bootcamp.backend.request.service.FeeCalculator;
import com.bootcamp.backend.support.Ver18Database;
import com.bootcamp.backend.support.Ver18SpringTest;
import com.bootcamp.backend.vehicle.entity.VehicleType;

/** P4 2단계 (계획 5-3): 등록 · 예상 운임 API 가 경유 할증과 긴급 할증을 같은 공식으로 계산합니다. */
class FareSurchargeIntegrationTest extends Ver18SpringTest {

    @org.springframework.test.context.bean.override.mockito.MockitoBean
    com.bootcamp.backend.request.service.RoadRouteService roads;

    @org.junit.jupiter.api.BeforeEach
    void fakeRoutingProvider() {
        org.mockito.Mockito.when(roads.fromAddresses(org.mockito.ArgumentMatchers.anyList(),
                org.mockito.ArgumentMatchers.anyBoolean())).thenAnswer(invocation -> {
            java.util.List<String> addresses = invocation.getArgument(0);
            var points = addresses.stream().map(address ->
                new com.bootcamp.backend.request.service.RoadRouteService.Point(
                    37.1 + addresses.indexOf(address) * 0.01, 127.1)).toList();
            return new com.bootcamp.backend.request.service.RoadRouteService.AddressRoute(
                new com.bootcamp.backend.request.service.RoadRouteService.Distance(80000,
                    java.util.List.of(80000L)), points);
        });
    }

	private static final BigDecimal KM = new BigDecimal("80");
	private static final BigDecimal TON = new BigDecimal("5");

	@Test
	void 경유지_1곳_긴급_등록은_8개_인자_공식으로_운임을_저장한다() throws Exception {
		String request = """
				{"vehicleCount":1,"urgent":true,
				"pickupAddress":"경기 평택시 포승읍 평택항로 100","pickupZonecode":"17711","pickupSido":"경기","pickupSigungu":"평택시",
				"pickupLat":36.9921,"pickupLng":127.1129,"pickupContactName":"박상차","pickupContactPhone":"010-4000-0001",
				"pickupAt":"2099-01-01T09:00:00",
				"deliveryAddress":"서울 성동구 성수이로 50","deliveryZonecode":"04790","deliverySido":"서울","deliverySigungu":"성동구",
				"deliveryLat":37.5446,"deliveryLng":127.0557,"deliveryContactName":"최하차","deliveryContactPhone":"010-4000-0002",
				"deliveryDueAt":"2099-01-01T12:00:00","cargoType":"GENERAL_GOODS","cargoTemperature":"AMBIENT",
				"excludedCargoConfirmed":true,"requiredVehicleType":"CARGO","requiredTonnage":5,"distanceKm":80,"paymentMethod":"RECEIPT",
				"stops":[{"address":"경기 수원시 영통구 광교로 145","zonecode":"16229","sido":"경기","sigungu":"수원시 영통구",
				  "lat":37.2954,"lng":127.0461,"contactName":"김경유","contactPhone":"010-4000-0003","scheduledAt":"2099-01-01T10:00:00"}],
				"cargoItems":[{"name":"모터 부품","quantityUnit":"PALLET","quantity":4,"weightKg":800,"pickupSeq":0,
				  "unloads":[{"stopSeq":1,"quantity":2}]}]}
				""";
		Res response = post("/api/requests", request, login("hwaju@test.com"));
		assertEquals(201, response.status(), response.body());
		long shipmentId = Long.parseLong(field(response.body(), "shipmentId"));

		// 50,000 + 80km(120,000) + 5톤(100,000) + 경유 1곳(20,000) + 긴급 (50,000 + 120,000 + 100,000) × 20%(54,000)
		int expected = FeeCalculator.calculate(KM, TON, VehicleType.CARGO, CargoTemperature.AMBIENT, false,
				TripType.ONE_WAY, 1, true);
		assertEquals(344_000, expected);
		try (var connection = Ver18Database.get().getPostgresDatabase().getConnection();
				var statement = connection.prepareStatement(
						"select estimated_fare, is_urgent from shipments where shipment_id = ?")) {
			statement.setLong(1, shipmentId);
			try (var rows = statement.executeQuery()) {
				assertTrue(rows.next());
				assertEquals(0, BigDecimal.valueOf(expected).compareTo(rows.getBigDecimal("estimated_fare")));
				assertTrue(rows.getBoolean("is_urgent"));
			}
		}
	}

	@Test
	void 예상_운임에_새_칸이_없으면_금액이_그대로이고_할증_칸은_0이다() throws Exception {
		Res response = post("/api/requests/estimate", """
				{"distanceKm":80,"requiredTonnage":5,"requiredVehicleType":"CARGO","cargoTemperature":"AMBIENT","fragile":false}
				""", null);
		assertEquals(200, response.status(), response.body());
		int before = FeeCalculator.calculate(KM, TON, VehicleType.CARGO, CargoTemperature.AMBIENT, false);
		assertEquals(String.valueOf(before), field(response.body(), "total"));
		assertEquals("0", field(response.body(), "stopFee"));
		assertEquals("0", field(response.body(), "urgentFee"));
		assertEquals("0", field(response.body(), "roundTripDiscount"));
	}

	@Test
	void 예상_운임은_긴급_경유_구분을_받아_계산한다() throws Exception {
		Res response = post("/api/requests/estimate", """
				{"distanceKm":80,"requiredTonnage":5,"requiredVehicleType":"CARGO","cargoTemperature":"AMBIENT","fragile":false,
				 "urgent":true,"stopCount":1,"tripType":"ONE_WAY"}
				""", null);
		assertEquals(200, response.status(), response.body());
		assertEquals("344000", field(response.body(), "total"));
		assertEquals("20000", field(response.body(), "stopFee"));
		assertEquals("54000", field(response.body(), "urgentFee"));
		assertEquals("0", field(response.body(), "roundTripDiscount"));

		Res roundTrip = post("/api/requests/estimate", """
				{"distanceKm":80,"requiredTonnage":5,"requiredVehicleType":"CARGO","cargoTemperature":"AMBIENT","fragile":false,
				 "stopCount":1,"tripType":"ROUND_TRIP"}
				""", null);
		assertEquals(200, roundTrip.status(), roundTrip.body());
		// 왕복: 거리 할인 24,000원, 사용자 경유지 1곳 할증 20,000원
		assertEquals("266000", field(roundTrip.body(), "total"));
		assertEquals("24000", field(roundTrip.body(), "roundTripDiscount"));
		assertEquals("20000", field(roundTrip.body(), "stopFee"));
	}

	@Test
	void 예상_운임은_범위_밖_입력을_400으로_막는다() throws Exception {
		String[] bad = {
				// 거리: 0 · 음수 · 2,000km 초과 · 정수 범위를 넘는 값 · 빠짐
				"{\"distanceKm\":0,\"requiredTonnage\":1}", "{\"distanceKm\":-5,\"requiredTonnage\":1}",
				"{\"distanceKm\":2001,\"requiredTonnage\":1}", "{\"distanceKm\":1000000000,\"requiredTonnage\":1}",
				"{\"requiredTonnage\":1}",
				// 톤수: 없는 톤수 · 0 · 음수 · 빠짐
				"{\"distanceKm\":80,\"requiredTonnage\":3}", "{\"distanceKm\":80,\"requiredTonnage\":100}",
				"{\"distanceKm\":80,\"requiredTonnage\":0}", "{\"distanceKm\":80,\"requiredTonnage\":-1}",
				"{\"distanceKm\":80}",
				// 빈 바디 · 경유지 수 범위 밖
				"{}", "{\"distanceKm\":80,\"requiredTonnage\":1,\"stopCount\":-1}",
				"{\"distanceKm\":80,\"requiredTonnage\":1,\"stopCount\":51}" };
		for (String body : bad) {
			Res response = post("/api/requests/estimate", body, null);
			assertEquals(400, response.status(), body + " → " + response.body());
		}
		// 화면 선택지와 경계값은 그대로 통과
		for (String body : new String[] { "{\"distanceKm\":0.1,\"requiredTonnage\":1.4}",
				"{\"distanceKm\":2000,\"requiredTonnage\":25}" }) {
			Res response = post("/api/requests/estimate", body, null);
			assertEquals(200, response.status(), body + " → " + response.body());
		}
	}
}
