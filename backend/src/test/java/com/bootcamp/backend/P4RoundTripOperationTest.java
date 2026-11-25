package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.*;
import static com.bootcamp.backend.P4RoundTripRegistrationTest.cargo;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.support.Ver18Database;
import com.bootcamp.backend.support.Ver18SpringTest;

/** 실제 API로 지원·선정·수락부터 복귀·화주 확인까지 검증합니다. */
class P4RoundTripOperationTest extends Ver18SpringTest {
    @org.springframework.test.context.bean.override.mockito.MockitoBean
    com.bootcamp.backend.request.service.RoadRouteService roads;
    @org.junit.jupiter.api.BeforeEach void routes() {
        org.mockito.Mockito.when(roads.fromAddresses(org.mockito.ArgumentMatchers.anyList(),org.mockito.ArgumentMatchers.anyBoolean()))
            .thenAnswer(inv -> {
                List<String> addresses=inv.getArgument(0);
                var points=java.util.stream.IntStream.range(0,addresses.size())
                    .mapToObj(i -> new com.bootcamp.backend.request.service.RoadRouteService.Point(37.5+i*.01,127)).toList();
                return new com.bootcamp.backend.request.service.RoadRouteService.AddressRoute(
                    new com.bootcamp.backend.request.service.RoadRouteService.Distance(100000,List.of(100000L)),points);
            });
    }

    @Test
    void 빈차도_복귀와_확인자입력_후에만_완료된다() throws Exception {
        runTrip(false, false, false);
    }

    @Test
    void 납품지에서_회수품을_싣고_출발지에서_내린다() throws Exception {
        runTrip(false, true, true);
    }

    @Test
    void 경유와_납품의_네가지_화물경로를_구분한다() throws Exception {
        runTrip(true, true, false);
    }

    private void runTrip(boolean stop, boolean recovery, boolean shortcut) throws Exception {
        String items = cargo("A-C", 0, 1, 1000, "[]");
        if (recovery) items += "," + cargo("C-A", stop ? 2 : 1, 1, 500, "[]");
        if (stop) items += "," + cargo("B-C", 1, 1, 1000, "[]")
                + "," + cargo("B-A", 1, 1, 200, "[{\"stopSeq\":3,\"quantity\":1}]");

        String shipper = login("hwaju@test.com"), driver = login("choi@test.com");
        Res created = post("/api/requests", P4RoundTripRegistrationTest.request(stop, "ROUND_TRIP", 1, items), shipper);
        assertEquals(201, created.status(), created.body());
        String shipment = field(created.body(), "shipmentId");
        Res applied = post("/api/requests/" + shipment + "/applications", "{}", driver);
        assertEquals(201, applied.status(), applied.body());
        Res selected = post("/api/applications/" + field(applied.body(), "shipmentApplicationId") + "/select", "{}", shipper);
        assertEquals(200, selected.status(), selected.body());
        String assignment = field(selected.body(), "shipmentAssignmentId");
        String base = "/api/assignments/" + assignment;
        assertEquals(200, post(base + "/accept", null, driver).status());
        assertEquals(200, post(base + "/depart", null, driver).status());
        // 기존 배차 상태 검사는 중복 출발에 400을 반환합니다.
        Res duplicateDepart = post(base + "/depart", null, driver);
        assertEquals(400, duplicateDepart.status(), duplicateDepart.body());
        Res visits = get(base + "/visits", driver);
        assertEquals(200, visits.status(), visits.body());
        List<String> ids = ids(visits.body());
        assertEquals(stop ? 4 : 3, ids.size(), visits.body());
        String pickup = ids.getFirst(), delivery = ids.get(ids.size() - 2), origin = ids.getLast();
        String returnPart = part(visits.body(), origin);
        assertTrue(returnPart.contains("\"visitRole\":\"RETURN\""), returnPart);
        assertTrue(returnPart.contains("경기 평택시 포승읍 평택항로 100"), returnPart);
        assertTrue(returnPart.contains("2099-01-01T20:00:00"), returnPart);
        assertFalse(part(visits.body(), pickup).contains("C-A"), visits.body());
        assertFalse(part(visits.body(), delivery).contains("B-A"), visits.body());
        assertEquals(recovery, part(visits.body(), delivery).contains("C-A"));

        // 복귀 건너뛰기 및 간편 완료로 납품·복귀를 한 번에 끝내기 금지
        assertEquals(409, post(path(base, origin, "arrive"), null, driver).status());
        assertEquals(409, post(base + "/complete", "{\"receiverName\":\"확인자\"}", driver).status());
        assertEquals(409, post(path(base, pickup, "complete"), null, driver).status());
        assertEquals(200, post(path(base, pickup, "arrive"), null, driver).status());
        Res picked = post(path(base, pickup, "complete"), null, driver);
        assertEquals(200, picked.status(), picked.body());
        assertEquals("PICKED_UP", field(picked.body(), "assignmentStatus"));

        if (stop) {
            assertEquals(200, post(path(base, ids.get(1), "arrive"), null, driver).status());
            assertEquals(200, post(path(base, ids.get(1), "complete"), "{}", driver).status()); // B는 상차만
        }
        assertEquals(200, post(path(base, delivery, "arrive"), null, driver).status());
        assertEquals(400, post(path(base, delivery, "complete"), "{}", driver).status());
        String deliveryBody = "{\"receiverName\":\"납품 인수자\"}";
        if (recovery && !stop) {
            // 요청을 상차→하차 순으로 보내도 실제 기록은 하차→상차 순이어야 합니다.
            long outbound = 0, inbound = 0;
            try (var c = Ver18Database.get().getPostgresDatabase().getConnection();
                 var s = c.prepareStatement("SELECT cargo_item_id,returns_to_origin FROM shipment_cargo_items WHERE shipment_id=?")) {
                s.setLong(1, Long.parseLong(shipment));
                try (var r = s.executeQuery()) {
                    while (r.next()) {
                        if (r.getBoolean(2)) inbound = r.getLong(1); else outbound = r.getLong(1);
                    }
                }
            }
            deliveryBody = """
                    {"receiverName":"납품 인수자","operations":[
                     {"cargoItemId":%d,"operationType":"LOAD","quantity":1,"weightKg":500},
                     {"cargoItemId":%d,"operationType":"UNLOAD","quantity":1,"weightKg":1000}]}
                    """.formatted(inbound, outbound);
        }
        Res delivered = post(path(base, delivery, "complete"), deliveryBody, driver);
        assertEquals(200, delivered.status(), delivered.body());
        assertEquals("PICKED_UP", field(delivered.body(), "assignmentStatus"));
        assertEquals(409, post("/api/requests/" + shipment + "/confirm", null, shipper).status());
        assertEquals(409, post(path(base, delivery, "complete"), "{\"receiverName\":\"중복\"}", driver).status());

        assertEquals(200, post(path(base, origin, "arrive"), null, driver).status());
        assertEquals(400, post(path(base, origin, "complete"), "{\"receiverName\":\"   \"}", driver).status());
        Res returned = post(shortcut ? base + "/complete" : path(base, origin, "complete"),
                "{\"receiverName\":\"복귀 확인자\"}", driver);
        assertEquals(200, returned.status(), returned.body());
        assertEquals("DELIVERED", field(returned.body(), "assignmentStatus"));
        assertEquals(409, post(path(base, origin, "complete"), "{\"receiverName\":\"중복\"}", driver).status());

        // 저장된 실제 작업이 계획한 화물 경로와 일치하고 중복되지 않는지 확인
        try (var c = Ver18Database.get().getPostgresDatabase().getConnection();
             var s = c.prepareStatement("SELECT i.name,e.visit_role,o.operation_type FROM shipment_cargo_operations o JOIN shipment_cargo_items i ON i.cargo_item_id=o.cargo_item_id JOIN shipment_stop_executions e ON e.stop_execution_id=o.stop_execution_id WHERE o.shipment_id=? ORDER BY o.cargo_operation_id")) {
            s.setLong(1, Long.parseLong(shipment));
            List<String> operations = new ArrayList<>();
            try (var r = s.executeQuery()) { while (r.next()) operations.add(r.getString(1) + ":" + r.getString(2) + ":" + r.getString(3)); }
            List<String> expected = new ArrayList<>(List.of("A-C:PICKUP:LOAD"));
            if (stop) expected.addAll(List.of("B-C:STOP:LOAD", "B-A:STOP:LOAD"));
            expected.add("A-C:DELIVERY:UNLOAD");
            if (stop) expected.add("B-C:DELIVERY:UNLOAD");
            if (recovery) expected.add("C-A:DELIVERY:LOAD");
            if (recovery) expected.add("C-A:RETURN:UNLOAD");
            if (stop) expected.add("B-A:RETURN:UNLOAD");
            // C에서는 납품품 하차가 회수품 상차보다 먼저 기록돼야 합니다.
            assertEquals(expected, operations);
        }
        Res shipperVisits = get("/api/requests/" + shipment + "/visits", shipper);
        assertEquals(200, shipperVisits.status(), shipperVisits.body());
        assertTrue(shipperVisits.body().contains("복귀 확인자"));
        Res confirmed = post("/api/requests/" + shipment + "/confirm", null, shipper);
        assertEquals(200, confirmed.status(), confirmed.body());
        assertEquals("COMPLETED", field(confirmed.body(), "assignmentStatus"));
        assertEquals(409, post("/api/requests/" + shipment + "/confirm", null, shipper).status());
    }

    private static String path(String base, String id, String action) {
        return base + "/visits/" + id + "/" + action;
    }

    private static List<String> ids(String json) {
        var m = Pattern.compile("\"executionId\":(\\d+)").matcher(json);
        List<String> result = new ArrayList<>();
        while (m.find()) result.add(m.group(1));
        return result;
    }

    private static String part(String json, String id) {
        int start = json.indexOf("\"executionId\":" + id + ",");
        assertTrue(start >= 0, json);
        int next = json.indexOf("\"executionId\":", start + 1);
        return json.substring(start, next < 0 ? json.length() : next);
    }
}
