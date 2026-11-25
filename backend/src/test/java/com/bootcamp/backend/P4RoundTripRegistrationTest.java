package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.support.Ver18Database;
import com.bootcamp.backend.support.Ver18SpringTest;

/** 등록 API와 실제 저장 내용을 검증합니다. RETURN 운행은 다음 단계에서 구현합니다. */
class P4RoundTripRegistrationTest extends Ver18SpringTest {
    @Test void missingWaypointAndDeliveryTimesAreCalculatedAndEarlierManualTimesAreRejected() throws Exception {
        String token=login("hwaju@test.com");
        String automatic=request(true,"ONE_WAY",1,cargo("자동 시간",0,2,200,"[{\"stopSeq\":1,\"quantity\":1}]"))
            .replace("\"scheduledAt\":\"2099-01-01T12:00:00\"","\"scheduledAt\":null")
            .replace("\"deliveryAt\":\"2099-01-01T18:00:00\"","\"deliveryAt\":null");
        Res created=post("/api/requests",automatic,token);
        assertEquals(201,created.status(),created.body());
        Res detail=get("/api/requests/"+field(created.body(),"shipmentId"),token);
        assertTrue(detail.body().contains("\"scheduledAt\":\"2099-01-01T11:00:00\""),detail.body());
        assertTrue(detail.body().contains("\"deliveryAt\":\"2099-01-01T13:00:00\""),detail.body());
        assertEquals(400,post("/api/requests",automatic.replace("\"scheduledAt\":null","\"scheduledAt\":\"2099-01-01T10:30:00\""),token).status());
        assertEquals(400,post("/api/requests",automatic.replace("\"deliveryAt\":null","\"deliveryAt\":\"2099-01-01T12:00:00\""),token).status());
    }
    @Test void schedulePreviewUsesOwnedCachedRouteAndUpdatesMinimumsAfterWaypointChanges() throws Exception {
        String token=login("hwaju@test.com");
        Res route=post("/api/requests/road-distance","{\"addresses\":[\"출발\",\"경유\",\"도착\"],\"roundTrip\":false}",token);
        assertEquals(200,route.status(),route.body());
        String body="{\"routeId\":\""+field(route.body(),"routeId")+"\",\"pickupAt\":\"2099-01-01T09:00:00\",\"stopTimes\":[null]}";
        Res automatic=post("/api/requests/schedule-preview",body,token);
        assertEquals(200,automatic.status(),automatic.body());
        assertTrue(automatic.body().contains("2099-01-01T11:00:00"),automatic.body());
        assertTrue(automatic.body().contains("2099-01-01T13:00:00"),automatic.body());
        Res later=post("/api/requests/schedule-preview",body.replace("[null]","[\"2099-01-01T15:00:00\"]"),token);
        assertEquals(200,later.status(),later.body());
        assertTrue(later.body().contains("2099-01-01T17:00:00"),later.body());
        assertEquals(403,post("/api/requests/schedule-preview",body,login("choi@test.com")).status());
    }
    @org.springframework.test.context.bean.override.mockito.MockitoBean
    com.bootcamp.backend.request.service.RoadRouteService roads;
    @org.junit.jupiter.api.BeforeEach
    void mockRoadProvider() {
        org.mockito.Mockito.when(roads.fromAddresses(org.mockito.ArgumentMatchers.anyList(), org.mockito.ArgumentMatchers.anyBoolean()))
            .thenAnswer(inv -> {
                java.util.List<String> addresses = inv.getArgument(0);
                var points = addresses.stream().map(a -> new com.bootcamp.backend.request.service.RoadRouteService.Point(37.5 + addresses.indexOf(a) * 0.01,127)).toList();
                return new com.bootcamp.backend.request.service.RoadRouteService.AddressRoute(
                    new com.bootcamp.backend.request.service.RoadRouteService.Distance(100000L, java.util.List.of(100000L)), points);
            });
    }


    static String cargo(String name, int from, int quantity, int weight, String unloads) {
        return """
                {"name":"%s","quantityUnit":"PALLET","quantity":%d,"weightKg":%d,
                 "pickupSeq":%d,"unloads":%s}
                """.formatted(name, quantity, weight, from, unloads);
    }

    static String request(boolean stop, String trip, int vehicles, String cargo) {
        String stops = stop ? """
                [{"address":"경기 수원시 영통구 광교로 145","zonecode":"16229","sido":"경기","sigungu":"수원시 영통구",
                  "lat":37.2954,"lng":127.0461,"contactName":"경유 담당자","contactPhone":"010-4000-0003",
                  "scheduledAt":"2099-01-01T12:00:00"}]
                """ : "[]";
        return """
                {"tripType":"%s","vehicleCount":%d,
                 "pickupAddress":"경기 평택시 포승읍 평택항로 100","pickupZonecode":"17711","pickupSido":"경기","pickupSigungu":"평택시",
                 "pickupLat":36.9921,"pickupLng":127.1129,"pickupContactName":"상차 담당자","pickupContactPhone":"010-4000-0001",
                 "pickupAt":"2099-01-01T09:00:00",
                 "deliveryAddress":"서울 성동구 성수이로 50","deliveryZonecode":"04790","deliverySido":"서울","deliverySigungu":"성동구",
                 "deliveryLat":37.5446,"deliveryLng":127.0557,"deliveryContactName":"납품 담당자","deliveryContactPhone":"010-4000-0002",
                 "deliveryAt":"2099-01-01T18:00:00","deliveryDueAt":"2099-01-01T20:00:00",
                 "cargoType":"GENERAL_GOODS","cargoTemperature":"AMBIENT","excludedCargoConfirmed":true,
                 "requiredVehicleType":"CARGO","requiredTonnage":5,"distanceKm":100,"paymentMethod":"RECEIPT",
                 "stops":%s,"cargoItems":[%s]}
                """.formatted(trip, vehicles, stops, cargo);
    }

    private long create(boolean stop, String cargo) throws Exception {
        Res response = post("/api/requests", request(stop, "ROUND_TRIP", 1, cargo), login("hwaju@test.com"));
        assertEquals(201, response.status(), response.body());
        return Long.parseLong(field(response.body(), "shipmentId"));
    }

    private void assertShipment(long id, String totalWeight, String maxWeight, int fare) throws Exception {
        try (var c = Ver18Database.get().getPostgresDatabase().getConnection();
             var s = c.prepareStatement("SELECT * FROM shipments WHERE shipment_id=?")) {
            s.setLong(1, id);
            try (var r = s.executeQuery()) {
                assertTrue(r.next());
                assertEquals("ROUND_TRIP", r.getString("trip_type"));
                assertEquals("서울 성동구 성수이로 50", r.getString("delivery_address"));
                assertNotEquals(r.getBigDecimal("pickup_lat"), r.getBigDecimal("delivery_lat"));
                assertEquals(0, new BigDecimal(totalWeight).compareTo(r.getBigDecimal("cargo_weight_kg")));
                assertEquals(0, new BigDecimal(maxWeight).compareTo(r.getBigDecimal("max_onboard_weight_kg")));
                assertEquals(0, BigDecimal.valueOf(fare).compareTo(r.getBigDecimal("estimated_fare")));
            }
        }
    }

    @Test
    void 경유없는_빈차복귀는_납품지를_유지한다() throws Exception {
        long id = create(false, cargo("납품품", 0, 4, 4000, "[]"));
        assertShipment(id, "4000", "4000", 270000);
        try (var c = Ver18Database.get().getPostgresDatabase().getConnection();
             var s = c.prepareStatement("SELECT count(*) FROM shipment_stops WHERE shipment_id=?")) {
            s.setLong(1, id);
            try (var r = s.executeQuery()) { assertTrue(r.next()); assertEquals(0, r.getInt(1)); }
        }
    }

    @Test
    void 납품지에서_4톤_회수해도_최대적재는_4톤이다() throws Exception {
        long id = create(false, cargo("납품품", 0, 4, 4000, "[]") + "," + cargo("회수품", 1, 4, 4000, "[]"));
        assertShipment(id, "8000", "4000", 270000);
        try (var c = Ver18Database.get().getPostgresDatabase().getConnection();
             var s = c.prepareStatement("SELECT returns_to_origin,pickup_stop_id,delivery_stop_id FROM shipment_cargo_items WHERE shipment_id=? AND name='회수품'")) {
            s.setLong(1, id);
            try (var r = s.executeQuery()) {
                assertTrue(r.next()); assertTrue(r.getBoolean(1)); assertNull(r.getObject(2)); assertNull(r.getObject(3));
            }
        }
    }

    @Test
    void 네가지_화물경로와_경유할증을_구별한다() throws Exception {
        long id = create(true, String.join(",",
                cargo("A-C", 0, 1, 1000, "[]"),
                cargo("C-A", 2, 1, 500, "[]"),
                cargo("B-C", 1, 1, 1000, "[]"),
                cargo("B-A", 1, 1, 200, "[{\"stopSeq\":3,\"quantity\":1}]")));
        assertShipment(id, "2700", "2200", 290000);
        try (var c = Ver18Database.get().getPostgresDatabase().getConnection();
             var s = c.prepareStatement("SELECT name,pickup_stop_id,delivery_stop_id,returns_to_origin FROM shipment_cargo_items WHERE shipment_id=?")) {
            s.setLong(1, id);
            try (var r = s.executeQuery()) {
                int count = 0;
                while (r.next()) {
                    count++;
                    String name = r.getString("name");
                    assertEquals(name.startsWith("B"), r.getObject("pickup_stop_id") != null);
                    assertNull(r.getObject("delivery_stop_id"));
                    assertEquals(name.endsWith("A"), r.getBoolean("returns_to_origin"));
                }
                assertEquals(4, count);
            }
        }
    }

    @Test
    void 회수구간_적재초과는_거절한다() throws Exception {
        Res r = post("/api/requests", request(false, "ROUND_TRIP", 1,
                cargo("납품품", 0, 1, 1000, "[]") + "," + cargo("회수품", 1, 1, 6000, "[]")), login("hwaju@test.com"));
        assertEquals(400, r.status(), r.body());
        assertTrue(r.body().contains("최대 동시 적재량"));
    }

    @Test
    void 편도_납품지상차와_복귀순번은_거절한다() throws Exception {
        String token = login("hwaju@test.com");
        for (String items : new String[] {
                cargo("잘못된 상차", 1, 1, 100, "[]"),
                cargo("잘못된 하차", 0, 1, 100, "[{\"stopSeq\":2,\"quantity\":1}]") }) {
            Res r = post("/api/requests", request(false, "ONE_WAY", 1, items), token);
            assertEquals(400, r.status(), r.body());
        }
    }

    @Test
    void 경유지_부분하차와_납품지하차의_수량과_무게를_보존한다() throws Exception {
        long id = create(true, cargo("분할 납품", 0, 3, 100, "[{\"stopSeq\":1,\"quantity\":1}]")
                + "," + cargo("회수품", 2, 1, 50, "[]"));
        assertShipment(id, "150", "100", 290000);
        try (var c = Ver18Database.get().getPostgresDatabase().getConnection();
             var s = c.prepareStatement("SELECT delivery_stop_id,quantity,weight_kg,returns_to_origin FROM shipment_cargo_items WHERE shipment_id=? AND name='분할 납품' ORDER BY delivery_stop_id NULLS LAST")) {
            s.setLong(1, id);
            try (var r = s.executeQuery()) {
                assertTrue(r.next());
                assertNotNull(r.getObject(1)); assertEquals(1, r.getInt(2));
                assertEquals(0, new BigDecimal("33.33").compareTo(r.getBigDecimal(3)));
                assertFalse(r.getBoolean(4));
                assertTrue(r.next());
                assertNull(r.getObject(1)); assertEquals(2, r.getInt(2));
                assertEquals(0, new BigDecimal("66.67").compareTo(r.getBigDecimal(3)));
                assertFalse(r.getBoolean(4)); assertFalse(r.next());
            }
        }
    }

    @Test
    void 왕복의_빈화물과_잘못된_완료기한은_거절한다() throws Exception {
        String token = login("hwaju@test.com");
        Res empty = post("/api/requests", request(false, "ROUND_TRIP", 1, ""), token);
        assertEquals(400, empty.status(), empty.body());
        Res due = post("/api/requests", request(false, "ROUND_TRIP", 1, cargo("납품품", 0, 1, 100, "[]"))
                .replace("2099-01-01T20:00:00", "2099-01-01T10:30:00"), token);
        assertEquals(400, due.status(), due.body());
    }

    @Test
    void 잘못된복귀화물은_거절하고_왕복여러대는_허용한다() throws Exception {
        String token = login("hwaju@test.com");
        for (String items : new String[] {
                cargo("원점 회귀", 0, 1, 100, "[{\"stopSeq\":2,\"quantity\":1}]"),
                cargo("복귀 상차", 2, 1, 100, "[]") }) {
            Res r = post("/api/requests", request(false, "ROUND_TRIP", 1, items), token);
            assertEquals(400, r.status(), r.body());
        }
        Res r = post("/api/requests", request(false, "ROUND_TRIP", 2, cargo("납품품", 0, 2, 100, "[]")), token);
        assertEquals(201, r.status(), r.body());
    }
    @Test
    void 왕복여러대의_납품회수총량과_개별적재한도를_DB에_보존한다() throws Exception {
        String items = cargo("납품",0,4,8000,"[]") + "," + cargo("회수",1,4,6000,"[]");
        Res response = post("/api/requests", request(false,"ROUND_TRIP",2,items),login("hwaju@test.com"));
        assertEquals(201,response.status(),response.body());
        assertEquals("2",field(response.body(),"vehicleCount"));
        var group = java.util.UUID.fromString(field(response.body(),"groupId"));
        try (var c = Ver18Database.get().getPostgresDatabase().getConnection();
             var s = c.prepareStatement("select count(*),sum(cargo_weight_kg),max(max_onboard_weight_kg) from shipments where group_id=?")) {
            s.setObject(1,group);
            try (var r = s.executeQuery()) {
                assertTrue(r.next()); assertEquals(2,r.getInt(1));
                assertEquals(0,new BigDecimal("14000").compareTo(r.getBigDecimal(2)));
                assertEquals(0,new BigDecimal("4000").compareTo(r.getBigDecimal(3)));
            }
            try (var q = c.prepareStatement("select sum(i.quantity),sum(i.weight_kg) from shipment_cargo_items i join shipments s using(shipment_id) where s.group_id=? and i.returns_to_origin")) {
                q.setObject(1,group);
                try (var r=q.executeQuery()) {
                    assertTrue(r.next()); assertEquals(4,r.getInt(1));
                    assertEquals(0,new BigDecimal("6000").compareTo(r.getBigDecimal(2)));
                }
            }
        }
    }

}
