package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import com.bootcamp.backend.support.Ver18Database;
import com.bootcamp.backend.support.Ver18SpringTest;

/** 실제 HTTP 등록 후 테스트용 ver18 DB를 조회합니다. 프런트나 운영 Supabase에는 접근하지 않습니다. */
class ShipmentRecruitmentIntegrationTest extends Ver18SpringTest {
    @org.springframework.test.context.bean.override.mockito.MockitoBean
    com.bootcamp.backend.request.service.RoadRouteService roads;
    @org.junit.jupiter.api.BeforeEach
    void mockRoadProvider() {
        org.mockito.Mockito.when(roads.fromAddresses(org.mockito.ArgumentMatchers.anyList(), org.mockito.ArgumentMatchers.anyBoolean()))
            .thenAnswer(inv -> {
                java.util.List<String> addresses = inv.getArgument(0);
                var points = addresses.stream().map(a -> new com.bootcamp.backend.request.service.RoadRouteService.Point(37.5 + addresses.indexOf(a) * 0.01,127)).toList();
                return new com.bootcamp.backend.request.service.RoadRouteService.AddressRoute(
                    new com.bootcamp.backend.request.service.RoadRouteService.Distance(80000L, java.util.List.of(80000L)), points);
            });
        org.mockito.Mockito.when(roads.distance(org.mockito.ArgumentMatchers.any())).thenReturn(
            com.bootcamp.backend.common.response.ApiResponse.ok(
                new com.bootcamp.backend.request.service.RoadRouteService.Distance(60000L,java.util.List.of(60000L))));
    }


	@Test
	void 모집3명은_같은묶음의_요청3건으로_저장되고_총량이_보존된다() throws Exception {
		Res response = post("/api/requests", request(3, 50, "200", 0, false), login("hwaju@test.com"));
		assertEquals(201, response.status(), response.body());
		assertEquals("3", field(response.body(), "vehicleCount"));
		assertTrue(response.body().contains("\"shipmentIds\""));
		UUID groupId = UUID.fromString(field(response.body(), "groupId"));
		// 차량별 상세에는 같은 모집 묶음의 요청들이 함께 표시됩니다.
		Res detail = get("/api/requests/" + field(response.body(), "shipmentId"), login("hwaju@test.com"));
		assertEquals(200, detail.status(), detail.body());
		assertEquals(4, count(detail.body(), "\"groupId\":\"" + groupId + "\""));
		assertEquals("0", field(detail.body(), "confirmedVehicleCount"));
		try (var connection = Ver18Database.get().getPostgresDatabase().getConnection();
				var statement = connection.prepareStatement("""
					select s.*, (select count(*) from shipment_status_histories h
					where h.shipment_id = s.shipment_id and h.target_type = 'SHIPMENT') as histories
					from shipments s where group_id = ? order by shipment_id
					""")) {
			statement.setObject(1, groupId);
			try (var rows = statement.executeQuery()) {
				BigDecimal fare = null;
				for (int quantity : new int[] {17, 17, 16}) {
					assertTrue(rows.next());
					assertEquals(1, rows.getInt("required_vehicle_count"));
					assertEquals(quantity, rows.getInt("cargo_quantity"));
					assertEquals(0, BigDecimal.valueOf(quantity * 4).compareTo(rows.getBigDecimal("cargo_weight_kg")));
					assertEquals("REQUESTED", rows.getString("status"));
					assertEquals(1, rows.getInt("histories"));
					if (fare == null) fare = rows.getBigDecimal("estimated_fare");
					assertEquals(0, fare.compareTo(rows.getBigDecimal("estimated_fare")));
					assertTrue(response.body().contains(String.valueOf(rows.getLong("shipment_id"))));
				}
				assertFalse(rows.next());
			}
			// 직행이므로 최종 하차 한 줄(50개 · 200kg)이 차량별 분할 후에도 그대로여야 합니다.
			try (var cargo = connection.prepareStatement("""
					select stop.seq, sum(i.quantity) as quantity, sum(i.weight_kg) as weight
					from shipment_cargo_items i join shipments s using (shipment_id)
					left join shipment_stops stop on stop.stop_id = i.delivery_stop_id
					where s.group_id = ? group by stop.seq order by stop.seq nulls last
					""")) {
				cargo.setObject(1, groupId);
				try (var rows = cargo.executeQuery()) {
					assertTrue(rows.next());
					assertNull(rows.getObject("seq"), "최종 하차지는 경유지 참조가 없습니다.");
					assertEquals(50, rows.getInt("quantity"));
					assertEquals(0, new BigDecimal("200").compareTo(rows.getBigDecimal("weight")));
					assertFalse(rows.next());
				}
			}
		}
	}

	@Test
	void 전체무게가_한대한도보다_커도_배분후_한도이하면_등록된다() throws Exception {
		String token = login("hwaju@test.com");
		Res response = post("/api/requests", request(3, 5, "2500", 0, false), token);
		assertEquals(201, response.status(), response.body());
		Res list = get("/api/requests?size=50", token);
		assertEquals(200, list.status(), list.body());
		assertEquals("0", field(list.body(), "stopCount"), "직행 요청은 경유 태그를 표시하지 않습니다.");
	}

	@Test
	void 경유지가_있어도_여러대_분할등록된다() throws Exception {
		String token = login("hwaju@test.com");
		Res several = post("/api/requests", request(3, 3, "12", 1, true), token);
		assertEquals(201, several.status(), several.body());
		assertEquals("3", field(several.body(), "vehicleCount"));

		Res single = post("/api/requests", request(1, 3, "12", 1, true), token);
		assertEquals(201, single.status(), single.body());
	}

	@ParameterizedTest
	@ValueSource(ints = {0, 101, 6})
	void 잘못된_모집수나_빈차량_생성은_거절한다(int count) throws Exception {
		Res response = post("/api/requests", request(count, 5, "200", 0, false), login("hwaju@test.com"));
		assertEquals(400, response.status(), response.body());
	}

	@Test
	void 배분후_적재초과시_요청일부도_저장하지_않는다() throws Exception {
		String title = "recruitment-test-" + UUID.randomUUID();
		String json = request(3, 4, "3000", 0, false).replace("\"vehicleCount\"", "\"title\":\"" + title + "\",\"vehicleCount\"");
		Res response = post("/api/requests", json, login("hwaju@test.com"));
		assertEquals(400, response.status(), response.body());
		try (var connection = Ver18Database.get().getPostgresDatabase().getConnection();
				var statement = connection.prepareStatement("select count(*) from shipments where title = ?")) {
			statement.setString(1, title);
			try (var rows = statement.executeQuery()) {
				assertTrue(rows.next());
				assertEquals(0, rows.getInt(1));
			}
		}
	}

	@Test
	void 기존형식의_직행요약도_여러대로_등록할수있다() throws Exception {
		String request = request(3, 50, "200", 0, false);
		request = request.substring(0, request.indexOf("\"cargoItems\""))
				+ "\"cargoPackagingType\":\"BOX\",\"cargoQuantity\":50,\"cargoWeightKg\":200}";
		Res response = post("/api/requests", request, login("hwaju@test.com"));
		assertEquals(201, response.status(), response.body());
		assertEquals("3", field(response.body(), "vehicleCount"));
	}

	private static String request(int count, int quantity, String weight, int unload, boolean withStop) {
		String stops = withStop ? """
				[{"address":"경기 수원시 광교로 145","zonecode":"16229","sido":"경기","sigungu":"수원시",
				"lat":37.2954,"lng":127.0461,"contactName":"경유 담당","contactPhone":"010-4000-0003",
				"scheduledAt":"2099-01-01T11:00:00"}]
				""" : "[]";
		String unloads = unload == 0 ? "[]" : "[{\"stopSeq\":1,\"quantity\":" + unload + "}]";
		return """
				{"vehicleCount":%d,
				"pickupAddress":"경기 평택시 평택항로 100","pickupZonecode":"17711","pickupSido":"경기","pickupSigungu":"평택시",
				"pickupLat":36.9921,"pickupLng":127.1129,"pickupContactName":"상차 담당","pickupContactPhone":"010-4000-0001",
				"pickupAt":"2099-01-01T09:00:00",
				"deliveryAddress":"서울 성동구 성수이로 50","deliveryZonecode":"04790","deliverySido":"서울","deliverySigungu":"성동구",
				"deliveryLat":37.5446,"deliveryLng":127.0557,"deliveryContactName":"하차 담당","deliveryContactPhone":"010-4000-0002",
				"deliveryDueAt":"2099-01-01T14:00:00","cargoType":"GENERAL_GOODS","cargoTemperature":"AMBIENT",
				"excludedCargoConfirmed":true,"requiredVehicleType":"CARGO","requiredTonnage":1,"distanceKm":80,"paymentMethod":"RECEIPT",
				"stops":%s,"cargoItems":[{"name":"부품","quantityUnit":"BOX","quantity":%d,"weightKg":%s,"pickupSeq":0,"unloads":%s}]}
				""".formatted(count, stops, quantity, weight, unloads);
	}
}
