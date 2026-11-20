package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import com.bootcamp.backend.request.service.RoadRouteService;
import com.bootcamp.backend.support.Ver18SpringTest;
import com.bootcamp.backend.support.Ver18Database;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import com.bootcamp.backend.history.service.StatusHistoryService;

/** Real HTTP and embedded PostgreSQL; only the external routing provider is replaced. */
class RegistrationTransactionBoundaryTest extends Ver18SpringTest {
    @MockitoBean RoadRouteService roads;
    @MockitoSpyBean StatusHistoryService history;

    private StatusHistoryService historyTarget() {
        return org.springframework.test.util.AopTestUtils.getUltimateTargetObject(history);
    }

    @BeforeEach
    void provider() {
        when(roads.fromAddresses(anyList(), anyBoolean())).thenAnswer(invocation -> {
            assertFalse(TransactionSynchronizationManager.isActualTransactionActive(),
                "Address/directions requests must not run inside a DB transaction");
            return new RoadRouteService.AddressRoute(new RoadRouteService.Distance(100000, List.of(100000L)),
                List.of(new RoadRouteService.Point(37.1, 127.1), new RoadRouteService.Point(37.2, 127.2)));
        });
        when(roads.distance(any())).thenAnswer(invocation -> {
            assertFalse(TransactionSynchronizationManager.isActualTransactionActive(),
                "Saved-request directions must run after the snapshot transaction ends");
            return com.bootcamp.backend.common.response.ApiResponse.ok(
                new RoadRouteService.Distance(100000, List.of(100000L)));
        });
    }

    @Test
    void newAndCopiedRequestsCallProviderOutsideTransaction() throws Exception {
        String token = login("hwaju@test.com");
        String body = P4RoundTripRegistrationTest.request(false, "ROUND_TRIP", 1,
            P4RoundTripRegistrationTest.cargo("납품", 0, 2, 100, "[]"));
        Res first = post("/api/requests", body, token);
        assertEquals(201, first.status(), first.body());
        String id = field(first.body(), "shipmentId");
        Res copied = post("/api/requests", body.replaceFirst("\\{", "{\"sourceShipmentId\":" + id + ","), token);
        assertEquals(201, copied.status(), copied.body());
        verify(roads, times(1)).fromAddresses(anyList(), anyBoolean());
        verify(roads, times(1)).distance(any());
        verify(roads, never()).pointForAddress(anyString());
    }

    @Test
    void quotedRegistrationPersistsPreviewFareWithoutRoutingAgain() throws Exception {
        String token = login("hwaju@test.com");
        Res route = post("/api/requests/road-distance", """
            {"addresses":["경기 평택시 포승읍 평택항로 100","서울 성동구 성수이로 50"],"roundTrip":true}
            """, token);
        assertEquals(200,route.status(),route.body());
        String routeId = field(route.body(),"routeId");
        java.util.UUID.fromString(routeId);
        Res quote = post("/api/requests/quotes", """
            {"routeId":"%s","pricing":{"requiredTonnage":5,"requiredVehicleType":"CARGO",
            "cargoTemperature":"AMBIENT","vehicleCount":1,"fragile":false,"urgent":false}}
            """.formatted(routeId), token);
        assertEquals(200,quote.status(),quote.body());
        assertEquals("270000",field(quote.body(),"total"));
        clearInvocations(roads);
        String body = P4RoundTripRegistrationTest.request(false,"ROUND_TRIP",1,
            P4RoundTripRegistrationTest.cargo("납품",0,2,100,"[]"))
            .replaceFirst("\\{", "{\"quoteId\":\"" + field(quote.body(),"quoteId") + "\",")
            .replace("\"distanceKm\":100", "\"distanceKm\":1");
        Res created = post("/api/requests",body,token);
        assertEquals(201,created.status(),created.body());
        verifyNoInteractions(roads);
        try (var c = Ver18Database.get().getPostgresDatabase().getConnection();
             var s = c.prepareStatement("select distance_km,estimated_fare from shipments where shipment_id=?")) {
            s.setLong(1,Long.parseLong(field(created.body(),"shipmentId")));
            try (var r=s.executeQuery()) {
                assertTrue(r.next());
                assertEquals(0,new java.math.BigDecimal("100").compareTo(r.getBigDecimal(1)));
                assertEquals(0,new java.math.BigDecimal("270000").compareTo(r.getBigDecimal(2)));
            }
        }
        Res duplicate = post("/api/requests",body,token);
        assertEquals(409,duplicate.status(),duplicate.body());
    }

    @Test
    void anonymousEstimateIgnoresAddressesAndNeverCallsProvider() throws Exception {
        Res response = post("/api/requests/estimate", """
            {"addresses":["출발","도착"],"distanceKm":100,"requiredTonnage":1,"tripType":"ONE_WAY"}
            """, null);
        assertEquals(200, response.status(), response.body());
        assertEquals("220000", field(response.body(), "total"));
        verifyNoInteractions(roads);
    }

    @Test
    void anonymousAddressOnlyPayloadCannotTriggerGeocoding() throws Exception {
        Res response = post("/api/requests/estimate", """
            {"addresses":["출발","경유","도착"],"distanceKm":0.1,"requiredTonnage":1,"stopCount":0}
            """, null);
        assertEquals(200, response.status(), response.body());
        assertEquals("70200", field(response.body(), "total"));
        assertEquals("0", field(response.body(), "stopFee"));
        verifyNoInteractions(roads);
    }

    @Test
    void numericRoundTripEstimateKeepsExistingFareRules() throws Exception {
        Res response = post("/api/requests/estimate", """
            {"distanceKm":100,"requiredTonnage":1,"tripType":"ROUND_TRIP","stopCount":1}
            """, null);
        assertEquals(200, response.status(), response.body());
        assertEquals("210000", field(response.body(), "total"));
        assertEquals("30000", field(response.body(), "roundTripDiscount"));
        verifyNoInteractions(roads);
    }

    @Test
    void secondVehicleFailureRollsBackFirstVehicleAndHistory() throws Exception {
        String title = "rollback-" + java.util.UUID.randomUUID();
        var calls = new java.util.concurrent.atomic.AtomicInteger();
        doAnswer(invocation -> {
            assertTrue(TransactionSynchronizationManager.isActualTransactionActive());
            if (calls.incrementAndGet() == 2)
                throw com.bootcamp.backend.common.exception.BusinessException.badRequest("test rollback");
            return invocation.callRealMethod();
        }).when(historyTarget()).recordShipment(any(), any(), any(), any());
        String body = P4RoundTripRegistrationTest.request(false, "ROUND_TRIP", 2,
            P4RoundTripRegistrationTest.cargo("납품", 0, 4, 100, "[]"));
        Res response = post("/api/requests", body.replaceFirst("\\{", "{\"title\":\"" + title + "\","),
            login("hwaju@test.com"));
        assertEquals(400, response.status(), response.body());
        assertEquals(2, calls.get());
        try (var c = Ver18Database.get().getPostgresDatabase().getConnection();
             var s = c.prepareStatement("select count(*) from shipments where title=?")) {
            s.setString(1, title);
            try (var r = s.executeQuery()) { assertTrue(r.next()); assertEquals(0, r.getInt(1)); }
        }
    }

    @Test
    void verificationRevokedDuringRoutingIsRejectedBeforeSave() throws Exception {
        String token = login("hwaju@test.com");
        java.sql.Timestamp original;
        try (var c = Ver18Database.get().getPostgresDatabase().getConnection();
             var s = c.prepareStatement("select phone_verified_at from users where email='hwaju@test.com'");
             var r = s.executeQuery()) {
            assertTrue(r.next()); original = r.getTimestamp(1);
        }
        when(roads.fromAddresses(anyList(), anyBoolean())).thenAnswer(invocation -> {
            assertFalse(TransactionSynchronizationManager.isActualTransactionActive());
            try (var c = Ver18Database.get().getPostgresDatabase().getConnection(); var s = c.createStatement()) {
                s.executeUpdate("update users set phone_verified_at=null where email='hwaju@test.com'");
            }
            return new RoadRouteService.AddressRoute(new RoadRouteService.Distance(100000, List.of(100000L)),
                List.of(new RoadRouteService.Point(37.1,127.1),new RoadRouteService.Point(37.2,127.2)));
        });
        try {
            Res response = post("/api/requests", P4RoundTripRegistrationTest.request(false,"ROUND_TRIP",1,
                P4RoundTripRegistrationTest.cargo("납품",0,2,100,"[]")), token);
            assertEquals(403,response.status(),response.body());
            verify(historyTarget(),never()).recordShipment(any(),any(),any(),any());
        } finally {
            try (var c = Ver18Database.get().getPostgresDatabase().getConnection();
                 var s = c.prepareStatement("update users set phone_verified_at=? where email='hwaju@test.com'")) {
                s.setTimestamp(1,original); s.executeUpdate();
            }
        }
    }

    @Test
    void myRequestListSearchesWholeListOnServer() throws Exception {
        String token = login("hwaju@test.com");
        String body = P4RoundTripRegistrationTest.request(false, "ROUND_TRIP", 1,
            P4RoundTripRegistrationTest.cargo("납품", 0, 2, 100, "[]"));
        Res created = post("/api/requests", body, token);
        assertEquals(201, created.status(), created.body());
        String id = field(created.body(), "shipmentId");
        String enc = java.nio.charset.StandardCharsets.UTF_8.name();
        // 주소 조각 · 요청번호는 찾고, 없는 말 · % 는 아무것도 못 찾음 (검색은 쪽이 아니라 전체에서)
        Res byAddress = get("/api/requests?size=50&keyword=" + java.net.URLEncoder.encode("평택항로", enc), token);
        assertEquals(200, byAddress.status(), byAddress.body());
        assertTrue(byAddress.body().contains("\"shipmentId\":" + id), byAddress.body());
        Res byId = get("/api/requests?size=50&keyword=" + id, token);
        assertTrue(byId.body().contains("\"shipmentId\":" + id), byId.body());
        Res none = get("/api/requests?size=50&keyword=" + java.net.URLEncoder.encode("없는주소zzz", enc), token);
        assertEquals("0", field(none.body(), "totalElements"), none.body());
        Res wildcard = get("/api/requests?size=50&keyword=%25", token);
        assertEquals("0", field(wildcard.body(), "totalElements"), wildcard.body());
        // 상차 기간: 아주 먼 과거 기간에는 안 나옴
        Res oldRange = get("/api/requests?size=50&from=2000-01-01T00:00:00&to=2000-02-01T00:00:00", token);
        assertEquals("0", field(oldRange.body(), "totalElements"), oldRange.body());
    }

    @Test
    void registrationRejectsBadPhoneLongNotesAndPastPickupWithClearMessage() throws Exception {
        String token = login("hwaju@test.com");
        String body = P4RoundTripRegistrationTest.request(false, "ROUND_TRIP", 1,
            P4RoundTripRegistrationTest.cargo("납품", 0, 2, 100, "[]"));
        Res phone = post("/api/requests", body.replaceAll("\"pickupContactPhone\"\\s*:\\s*\"[^\"]*\"", "\"pickupContactPhone\":\"abc\""), token);
        assertEquals(400, phone.status(), phone.body());
        assertTrue(phone.body().contains("연락처"), phone.body());
        Res notes = post("/api/requests", body.replaceFirst("\\{", "{\"notes\":\"" + "가".repeat(501) + "\","), token);
        assertEquals(400, notes.status(), notes.body());
        Res past = post("/api/requests", body.replaceAll("\"pickupAt\"\\s*:\\s*\"[^\"]*\"","\"pickupAt\":\"2020-01-01T10:00:00\""), token);
        assertEquals(400, past.status(), past.body());
        assertTrue(past.body().contains("1시간 이후"), past.body());
    }
}
