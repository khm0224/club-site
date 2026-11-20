package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import com.bootcamp.backend.support.*;
import com.bootcamp.backend.request.service.RoadRouteService;

class CompanyVehicleReservationIntegrationTest extends Ver18SpringTest {
    @MockitoBean RoadRouteService roads;
    @org.springframework.beans.factory.annotation.Autowired
    com.bootcamp.backend.assignment.service.AcceptService openRequests;
    @BeforeEach void routes() {
        when(roads.fromAddresses(anyList(),anyBoolean())).thenReturn(new RoadRouteService.AddressRoute(
            new RoadRouteService.Distance(100000,List.of(100000L)),
            List.of(new RoadRouteService.Point(37,127),new RoadRouteService.Point(38,128))));
    }
    long car(boolean approved,String type,boolean own) throws Exception {
        try(var c=Ver18Database.get().getPostgresDatabase().getConnection();var s=c.createStatement();var r=s.executeQuery("""
            insert into vehicles(owner_type,owner_company_id,plate_number,vehicle_type,tonnage,status,verification_status,created_at)
            select 'COMPANY',company_id,'%s','%s',5,'AVAILABLE','%s',localtimestamp from companies
            where business_number='%s' returning vehicle_id
            """.formatted(UUID.randomUUID().toString().substring(0,18),type,approved?"APPROVED":"NOT_APPROVED",own?"4567890121":"2208162517"))) {
            assertTrue(r.next()); return r.getLong(1);
        }
    }
    String body(long vehicle) {
        return P4RoundTripRegistrationTest.request(false,"ONE_WAY",2,
            P4RoundTripRegistrationTest.cargo("납품",0,4,400,"[]"))
            .replaceFirst("\\{","{\"providedVehicleCount\":1,\"providedVehicles\":[{\"vehicleNumber\":2,\"vehicleId\":"+vehicle+"}],");
    }
    @Test void reservesSelectedSecondPlanAndReleasesAfterCancellation() throws Exception {
        long vehicle=car(true,"CARGO",true); String token=login("hwaju@test.com");
        Res created=post("/api/requests",body(vehicle),token);
        assertEquals(201,created.status(),created.body());
        String group=field(created.body(),"groupId");
        try(var c=Ver18Database.get().getPostgresDatabase().getConnection();var s=c.prepareStatement("""
            select s.vehicle_provision_type,r.vehicle_id from shipments s left join company_vehicle_reservations r
            on r.shipment_id=s.shipment_id where s.group_id=? order by s.shipment_id
            """)) {
            s.setObject(1,UUID.fromString(group));
            try(var r=s.executeQuery()) {
                assertTrue(r.next()); assertEquals("DRIVER_PROVIDED",r.getString(1)); assertNull(r.getObject(2));
                assertTrue(r.next()); assertEquals("COMPANY_PROVIDED",r.getString(1)); assertEquals(vehicle,r.getLong(2));
            }
        }
        assertEquals(409,post("/api/requests",body(vehicle),token).status());
        try(var c=Ver18Database.get().getPostgresDatabase().getConnection();var s=c.prepareStatement("update shipments set status='CANCELLED' where group_id=?")) { s.setObject(1,UUID.fromString(group)); s.executeUpdate(); }
        Res again=post("/api/requests",body(vehicle),token);
        assertEquals(201,again.status(),again.body());
    }
    @Test void mixedProvisionShowsBothPlansAndAppliesToSelectedCompanyVehiclePlan() throws Exception {
        long vehicle=car(true,"CARGO",true);
        Res created=post("/api/requests",body(vehicle),login("hwaju@test.com"));
        assertEquals(201,created.status(),created.body());
        String group=field(created.body(),"groupId");
        long driverUser,first,second;
        try(var c=Ver18Database.get().getPostgresDatabase().getConnection();var s=c.createStatement()) {
            try(var r=s.executeQuery("select user_id from users where email='choi@test.com'")) { assertTrue(r.next());driverUser=r.getLong(1); }
            s.executeUpdate("update drivers set is_drivable=true where user_id="+driverUser);
            try(var r=s.executeQuery("select shipment_id from shipments where group_id='"+group+"' order by shipment_id")) {
                assertTrue(r.next());first=r.getLong(1);assertTrue(r.next());second=r.getLong(1);
            }
        }
        var rows=openRequests.getOpenList(driverUser,"latest",1,50).getContent().stream()
            .filter(r -> UUID.fromString(group).equals(r.item().shipment().groupId())).toList();
        assertEquals(2,rows.size());
        assertTrue(rows.stream().anyMatch(r -> r.item().shipment().shipmentId()==first));
        assertTrue(rows.stream().anyMatch(r -> r.item().shipment().shipmentId()==second));
        Res applied=post("/api/requests/"+second+"/applications","{}",login("choi@test.com"));
        assertEquals(201,applied.status(),applied.body());
        assertEquals(""+second,field(applied.body(),"shipmentId"));
    }
    @Test void driverVehiclePlansWithDifferentRoutesAndFaresAreSeparate() throws Exception {
        String request=P4RoundTripRegistrationTest.request(false,"ONE_WAY",2,
            P4RoundTripRegistrationTest.cargo("납품",0,4,400,"[]"))
            .replaceFirst("\\{","{\"providedVehicleCount\":0,");
        Res created=post("/api/requests",request,login("hwaju@test.com"));
        assertEquals(201,created.status(),created.body());
        String group=field(created.body(),"groupId");
        long driverUser,second;
        long personalVehicle=car(true,"CARGO",true);
        try(var c=Ver18Database.get().getPostgresDatabase().getConnection();var s=c.createStatement()) {
            try(var r=s.executeQuery("select user_id from users where email='choi@test.com'")) { assertTrue(r.next());driverUser=r.getLong(1); }
            s.executeUpdate("update drivers set is_drivable=true where user_id="+driverUser);
            s.executeUpdate("update vehicles set owner_type='USER', owner_company_id=null, owner_user_id="+driverUser+" where vehicle_id="+personalVehicle);
            try(var r=s.executeQuery("select max(shipment_id) from shipments where group_id='"+group+"'")) { assertTrue(r.next());second=r.getLong(1); }
            s.executeUpdate("update shipments set distance_km=200,estimated_fare=500000 where shipment_id="+second);
        }
        var rows=openRequests.getOpenList(driverUser,"latest",1,50).getContent().stream()
            .filter(r -> UUID.fromString(group).equals(r.item().shipment().groupId())).toList();
        assertEquals(2,rows.size());
        Res applied=post("/api/requests/"+second+"/applications","{}",login("choi@test.com"));
        assertEquals(201,applied.status(),applied.body());
        assertEquals(""+second,field(applied.body(),"shipmentId"));
    }
    @Test void rejectsWrongCompanyUnapprovedAndOverloadedVehicles() throws Exception {
        String token=login("hwaju@test.com");
        assertEquals(400,post("/api/requests",body(car(true,"CARGO",false)),token).status());
        assertEquals(400,post("/api/requests",body(car(false,"CARGO",true)),token).status());
        long small=car(true,"CARGO",true);
        try(var c=Ver18Database.get().getPostgresDatabase().getConnection();var s=c.createStatement()) { s.executeUpdate("update vehicles set tonnage=1 where vehicle_id="+small); }
        assertEquals(400,post("/api/requests",body(small),token).status());
    }
    @Test void tenTonVehicleIsAvailableForLowerTonnageButNotElevenTons() throws Exception {
        long vehicle=car(true,"CARGO",true);
        try(var c=Ver18Database.get().getPostgresDatabase().getConnection();var s=c.createStatement()) { s.executeUpdate("update vehicles set tonnage=10 where vehicle_id="+vehicle); }
        String token=login("hwaju@test.com");
        String requested=body(vehicle).replace("\"requiredTonnage\":5","\"requiredTonnage\":2.5");
        Res lower=post("/api/companies/me/vehicles/available",requested,token);
        assertEquals(200,lower.status(),lower.body());
        assertTrue(lower.body().contains("\"id\":"+vehicle+","));
        Res higher=post("/api/companies/me/vehicles/available",requested.replace("\"requiredTonnage\":2.5","\"requiredTonnage\":11"),token);
        assertEquals(200,higher.status(),higher.body());
        assertFalse(higher.body().contains("\"id\":"+vehicle+","));
        try(var c=Ver18Database.get().getPostgresDatabase().getConnection();var s=c.createStatement()) { s.executeUpdate("update vehicles set status='MAINTENANCE' where vehicle_id="+vehicle); }
        Res maintenance=post("/api/companies/me/vehicles/available",requested,token);
        assertEquals(200,maintenance.status(),maintenance.body());
        assertFalse(maintenance.body().contains("\"id\":"+vehicle+","));
        assertEquals(400,post("/api/requests",requested,token).status());
    }
    @Test void concurrentRequestsCannotReserveSameVehicle() throws Exception {
        String token=login("hwaju@test.com"); String body=body(car(true,"CARGO",true));
        try(var pool=java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var a=pool.submit(() -> post("/api/requests",body,token));
            var b=pool.submit(() -> post("/api/requests",body,token));
            var codes=new ArrayList<>(List.of(a.get().status(),b.get().status()));
            Collections.sort(codes); assertEquals(List.of(201,409),codes);
        }
    }
}
