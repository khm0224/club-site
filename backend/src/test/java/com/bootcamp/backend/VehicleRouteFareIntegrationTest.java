package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import com.bootcamp.backend.request.service.RoadRouteService;
import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.support.*;

/** Real HTTP + DB: only directions data is fake, with deliberately different path distances. */
class VehicleRouteFareIntegrationTest extends Ver18SpringTest {
    @MockitoBean RoadRouteService roads;

    @ParameterizedTest @CsvSource({"false,false,0","true,false,1","false,true,2","true,true,1"})
    void perVehicleRouteFareIsQuotedAndPersisted(boolean roundTrip, boolean optimize, int providedCount) throws Exception {
        when(roads.fromAddresses(anyList(),eq(roundTrip))).thenAnswer(inv -> {
            assertFalse(TransactionSynchronizationManager.isActualTransactionActive());
            return new RoadRouteService.AddressRoute(new RoadRouteService.Distance(roundTrip?200000:100000,List.of(50000L,50000L)),
                List.of(new RoadRouteService.Point(37.1,127.1),new RoadRouteService.Point(37.2,127.2),new RoadRouteService.Point(37.3,127.3)));
        });
        when(roads.distance(any())).thenAnswer(inv -> {
            assertFalse(TransactionSynchronizationManager.isActualTransactionActive());
            RoadRouteService.RouteRequest route=inv.getArgument(0);
            assertEquals(roundTrip?3:2,route.points().size());
            assertFalse(route.points().contains(new RoadRouteService.Point(37.2,127.2)));
            return ApiResponse.ok(new RoadRouteService.Distance(roundTrip?80000:40000,List.of(40000L)));
        });
        String token=login("hwaju@test.com");
        Res route=post("/api/requests/road-distance","""
            {"addresses":["경기 평택시 포승읍 평택항로 100","경기 수원시 영통구 광교로 145","서울 성동구 성수이로 50"],"roundTrip":%s}
            """.formatted(roundTrip),token);
        assertEquals(200,route.status(),route.body());
        String cargo=P4RoundTripRegistrationTest.cargo("B물품",0,optimize?6:1,optimize?600:200,
            "[{\"stopSeq\":1,\"quantity\":"+(optimize?6:1)+"}]")
            +","+P4RoundTripRegistrationTest.cargo("C물품",0,optimize?6:3,optimize?600:300,"[]");
        if(roundTrip) cargo+=","+P4RoundTripRegistrationTest.cargo("회수",2,2,100,"[]");
        Res quote=post("/api/requests/quotes","""
            {"routeId":"%s","pricing":{"requiredTonnage":1,"requiredVehicleType":"CARGO","cargoTemperature":"AMBIENT",
            "vehicleCount":2,"fragile":false,"urgent":false},"cargoItems":[%s]}
            """.formatted(field(route.body(),"routeId"),cargo),token);
        assertEquals(200,quote.status(),quote.body());
        assertEquals(roundTrip?"496000":"370000",field(quote.body(),"total"));
        verify(roads,times(1)).distance(any());
        clearInvocations(roads);
        String body=P4RoundTripRegistrationTest.request(true,roundTrip?"ROUND_TRIP":"ONE_WAY",2,cargo)
            .replace("\"requiredTonnage\":5","\"requiredTonnage\":1")
            .replaceFirst("\\{","{\"providedVehicleCount\":"+providedCount+",\"quoteId\":\""+field(quote.body(),"quoteId")+"\",");
        var selections=new java.util.ArrayList<String>();
        for(int i=0;i<providedCount;i++) {
            try(var c=Ver18Database.get().getPostgresDatabase().getConnection();var s=c.createStatement();var r=s.executeQuery("""
                insert into vehicles(owner_type,owner_company_id,plate_number,vehicle_type,tonnage,status,verification_status,created_at)
                select 'COMPANY',company_id,'테스트%s','CARGO',5,'AVAILABLE','APPROVED',localtimestamp
                from companies where business_number='4567890121' returning vehicle_id
                """.formatted(java.util.UUID.randomUUID().toString().substring(0,12)))) {
                assertTrue(r.next());
                selections.add("{\"vehicleNumber\":"+(2-i)+",\"vehicleId\":"+r.getLong(1)+"}");
            }
        }
        body=body.replaceFirst("\\{","{\"providedVehicles\":["+String.join(",",selections)+"],");
        for (int invalid : new int[]{-1,3}) {
            Res rejected=post("/api/requests",body.replace("\"providedVehicleCount\":"+providedCount,
                "\"providedVehicleCount\":"+invalid),token);
            assertEquals(400,rejected.status(),rejected.body());
        }
        Res tampered=post("/api/requests",body.replace("\"weightKg\":"+(optimize?600:300),"\"weightKg\":301"),token);
        assertEquals(409,tampered.status(),tampered.body());
        Res created=post("/api/requests",body,token);
        assertEquals(201,created.status(),created.body());
        verifyNoInteractions(roads);
        try(var c=Ver18Database.get().getPostgresDatabase().getConnection();
            var s=c.prepareStatement("select count(*) from shipments where group_id=? and vehicle_provision_type='COMPANY_PROVIDED'")) {
            s.setObject(1,java.util.UUID.fromString(field(created.body(),"groupId")));
            try(var r=s.executeQuery()) { assertTrue(r.next()); assertEquals(providedCount,r.getInt(1)); }
        }
        try(var c=Ver18Database.get().getPostgresDatabase().getConnection();
            var s=c.prepareStatement("""
                select s.distance_km,s.estimated_fare,s.cargo_quantity,s.cargo_weight_kg,
                    (select count(*) from shipment_stops st where st.shipment_id=s.shipment_id) as stops
                from shipments s where group_id=? order by distance_km desc,shipment_id
                """)) {
            s.setObject(1,java.util.UUID.fromString(field(created.body(),"groupId")));
            try(var r=s.executeQuery()) {
                assertTrue(r.next());
                assertEquals(0,BigDecimal.valueOf(roundTrip?200:100).compareTo(r.getBigDecimal(1)));
                assertEquals(0,BigDecimal.valueOf(roundTrip?330000:240000).compareTo(r.getBigDecimal(2)));
                assertEquals(1,r.getInt("stops"));
                BigDecimal weight=r.getBigDecimal("cargo_weight_kg");
                int quantity=r.getInt("cargo_quantity");
                assertTrue(r.next());
                assertEquals(0,BigDecimal.valueOf(roundTrip?80:40).compareTo(r.getBigDecimal(1)));
                assertEquals(0,BigDecimal.valueOf(roundTrip?166000:130000).compareTo(r.getBigDecimal(2)));
                assertEquals(0,r.getInt("stops"));
                assertEquals(0,BigDecimal.valueOf((optimize?1200:500)+(roundTrip?100:0)).compareTo(weight.add(r.getBigDecimal("cargo_weight_kg"))));
                assertEquals((optimize?12:4)+(roundTrip?2:0),quantity+r.getInt("cargo_quantity"));
                assertFalse(r.next());
            }
        }
    }
}
