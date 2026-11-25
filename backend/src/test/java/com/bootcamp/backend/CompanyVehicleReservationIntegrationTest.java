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
    private final Set<Long> selectedPlans=new HashSet<>();
    private final Set<Long> testVehicles=new HashSet<>();
    @Test void oldMissingDeliveryTimeIsCalculatedOnceAndShownInCalendarWithoutReplacingManualValues() throws Exception {
        long vehicle=car(true,"CARGO",true);
        String token=login("hwaju@test.com");
        Res created=post("/api/requests",body(vehicle),token);
        assertEquals(201,created.status(),created.body());
        long shipment=scalar("select shipment_id from company_vehicle_reservations where vehicle_id="+vehicle);
        selectedPlans.add(shipment);
        executeSql("update shipments set delivery_at=null where shipment_id="+shipment);
        executeSql("delete from shipment_delivery_estimates where shipment_id="+shipment);
        when(roads.distance(any())).thenReturn(com.bootcamp.backend.common.response.ApiResponse.ok(
            new RoadRouteService.Distance(100000,List.of(100000L),List.of(7200L))));
        clearInvocations(roads);
        String calendar="/api/companies/me/vehicles/"+vehicle+"/schedule?from=2099-01-01&to=2099-01-02";
        assertEquals(403,get(calendar,login("choi@test.com")).status());
        verify(roads,never()).distance(any());
        Res calculated=get(calendar,token);
        assertEquals(200,calculated.status(),calculated.body());
        assertTrue(calculated.body().contains("\"deliveryAt\":\"2099-01-01T12:00:00\""),calculated.body());
        assertTrue(calculated.body().contains("\"deliveryTimeSource\":\"AUTO\""),calculated.body());
        assertEquals(1,scalar("select count(*) from shipments where shipment_id="+shipment+" and delivery_at is null"));
        Res request=get("/api/requests/"+shipment,token);
        assertTrue(request.body().contains("\"deliveryAt\":\"2099-01-01T12:00:00\""),request.body());
        assertEquals(200,get(calendar,token).status());
        verify(roads,times(1)).distance(any());
        Res manual=patch("/api/requests/"+shipment+"/delivery-time","{\"deliveryAt\":\"2099-01-01T12:30:00\"}",token);
        assertEquals(200,manual.status(),manual.body());
        Res changed=get(calendar,token);
        assertTrue(changed.body().contains("\"deliveryAt\":\"2099-01-01T12:30:00\""),changed.body());
        assertTrue(changed.body().contains("\"deliveryTimeSource\":\"MANUAL\""),changed.body());
        verify(roads,times(1)).distance(any());
    }
    @Test void deliveryEstimateIsAutomaticUnlessProvidedAndEditsReachVehicleCalendar() throws Exception {
        long vehicle=car(true,"CARGO",true);
        String token=login("hwaju@test.com");
        String automatic=body(vehicle).replace("\"deliveryAt\":\"2099-01-01T18:00:00\"","\"deliveryAt\":null");
        Res created=post("/api/requests",automatic,token);
        assertEquals(201,created.status(),created.body());
        long shipment=scalar("select shipment_id from company_vehicle_reservations where vehicle_id="+vehicle);
        selectedPlans.add(shipment);
        Res detail=get("/api/requests/"+shipment,token);
        assertEquals(200,detail.status(),detail.body());
        assertTrue(detail.body().contains("\"deliveryAt\":\"2099-01-01T12:00:00\""),detail.body());
        assertTrue(detail.body().contains("\"source\":\"AUTO\""),detail.body());
        String endpoint="/api/requests/"+shipment+"/delivery-time";
        Res manual=patch(endpoint,"{\"deliveryAt\":\"2099-01-01T12:30:00\"}",token);
        assertEquals(200,manual.status(),manual.body());
        assertTrue(manual.body().contains("\"source\":\"MANUAL\""),manual.body());
        String calendar="/api/companies/me/vehicles/"+vehicle+"/schedule?from=2099-01-01&to=2099-01-02";
        Res schedule=get(calendar,token);
        assertEquals(200,schedule.status(),schedule.body());
        assertTrue(schedule.body().contains("\"deliveryAt\":\"2099-01-01T12:30:00\""),schedule.body());
        assertTrue(schedule.body().contains("\"deliveryTimeSource\":\"MANUAL\""),schedule.body());
        assertEquals(403,patch(endpoint,"{\"deliveryAt\":\"2099-01-01T12:30:00\"}",login("choi@test.com")).status());
        assertEquals(400,patch(endpoint,"{\"deliveryAt\":\"2099-01-01T08:00:00\"}",token).status());
        Res restored=patch(endpoint,"{\"deliveryAt\":null}",token);
        assertEquals(200,restored.status(),restored.body());
        assertTrue(restored.body().contains("\"deliveryAt\":\"2099-01-01T12:00:00\""),restored.body());
        executeSql("update shipments set status='CANCELLED' where shipment_id="+shipment);
        assertEquals(409,patch(endpoint,"{\"deliveryAt\":\"2099-01-01T12:30:00\"}",token).status());
        long secondVehicle=car(true,"CARGO",true);
        Res explicit=post("/api/requests",body(secondVehicle),token);
        assertEquals(201,explicit.status(),explicit.body());
        long explicitId=scalar("select shipment_id from company_vehicle_reservations where vehicle_id="+secondVehicle);
        selectedPlans.add(explicitId);
        Res saved=get("/api/requests/"+explicitId,token);
        assertTrue(saved.body().contains("\"deliveryAt\":\"2099-01-01T18:00:00\""),saved.body());
        assertTrue(saved.body().contains("\"source\":\"MANUAL\""),saved.body());
        long impossibleVehicle=car(true,"CARGO",true);
        String impossible=body(impossibleVehicle).replace("\"deliveryAt\":\"2099-01-01T18:00:00\"","\"deliveryAt\":null")
            .replace("\"deliveryDueAt\":\"2099-01-01T20:00:00\"","\"deliveryDueAt\":\"2099-01-01T11:00:00\"");
        assertEquals(400,post("/api/requests",impossible,token).status());
        assertEquals(0,scalar("select count(*) from company_vehicle_reservations where vehicle_id="+impossibleVehicle));
    }
    @Test void calendarCombinesReservationAndAssignmentAndFindsNightTransportAcrossDays() throws Exception {
        long vehicle=car(true,"CARGO",true);
        Res created=post("/api/requests",body(vehicle),login("hwaju@test.com"));
        assertEquals(201,created.status(),created.body());
        long shipment=scalar("select shipment_id from company_vehicle_reservations where vehicle_id="+vehicle);
        selectedPlans.add(shipment);
        executeSql("update shipments set pickup_at='2030-05-10 23:30',delivery_at='2030-05-11 02:15',delivery_due_at=null where shipment_id="+shipment);
        long user=scalar("select user_id from users where email='hwaju@test.com'");
        var from=java.time.LocalDate.of(2030,5,11);
        var reserved=companyVehicles.schedule(user,vehicle,from,from.plusDays(1));
        assertEquals(1,reserved.size());
        assertNull(reserved.getFirst().assignmentStatus());
        assertEquals(30,reserved.getFirst().pickupAt().getMinute());
        assertEquals(15,reserved.getFirst().deliveryAt().getMinute());
        executeSql("""
            insert into shipment_assignments(shipment_id,driver_id,vehicle_id,assigned_by_user_id,status,assigned_at,accepted_at)
            select s.shipment_id,d.driver_id,%s,s.created_by_user_id,'ACCEPTED',localtimestamp,localtimestamp
            from shipments s,drivers d join users u on u.user_id=d.user_id
            where s.shipment_id=%s and u.email='choi@test.com'
            """.formatted(vehicle,shipment));
        try {
            var assigned=companyVehicles.schedule(user,vehicle,from,from.plusDays(1));
            assertEquals(1,assigned.size(),"Reservation and assignment must not duplicate a transport");
            assertEquals("ACCEPTED",assigned.getFirst().assignmentStatus());
            assertNotNull(assigned.getFirst().driver());
            assertTrue(assigned.getFirst().canViewRequest());
            executeSql("update shipments set delivery_at=null where shipment_id="+shipment);
            executeSql("delete from shipment_delivery_estimates where shipment_id="+shipment);
            when(roads.distance(any())).thenThrow(com.bootcamp.backend.common.exception.BusinessException.badRequest("경로 조회 실패"));
            var unknown=companyVehicles.schedule(user,vehicle,from.plusDays(1),from.plusDays(2));
            assertEquals(1,unknown.size());
            assertNull(unknown.getFirst().deliveryAt());
            executeSql("update shipment_assignments set picked_up_at='2030-05-10 23:45',delivered_at='2030-05-11 03:20',status='COMPLETED',ended_at='2030-05-11 03:30' where shipment_id="+shipment);
            var completed=companyVehicles.schedule(user,vehicle,from,from.plusDays(1));
            assertEquals(1,completed.size());
            assertEquals(45,completed.getFirst().pickedUpAt().getMinute());
            assertEquals(20,completed.getFirst().deliveredAt().getMinute());
            assertTrue(companyVehicles.schedule(user,vehicle,from.plusDays(1),from.plusDays(2)).isEmpty());
        } finally {
            executeSql("update shipment_assignments set status='CANCELLED',ended_at=localtimestamp where shipment_id="+shipment);
        }
    }
    @AfterEach void closeSelectedTestPlans() throws Exception {
        for(long id:selectedPlans) {
            executeSql("delete from company_vehicle_loans where shipment_id="+id);
            executeSql("update shipment_assignments set status='CANCELLED',ended_at=localtimestamp,cancellation_reason='test cleanup' where shipment_id="+id+" and status in ('PENDING','ACCEPTED','DEPARTED','PICKED_UP','DELIVERED')");
            executeSql("update shipments set status='CANCELLED' where shipment_id="+id);
        }
        // 본인 차량으로 전환한 테스트 차량도 다른 기사 유형 테스트의 자동 선택에 섞이지 않게 한다.
        for(long id:testVehicles) executeSql("update vehicles set status='INACTIVE' where vehicle_id="+id);
    }
    @MockitoBean RoadRouteService roads;
    @org.springframework.beans.factory.annotation.Autowired
    com.bootcamp.backend.assignment.service.AcceptService openRequests;
    @org.springframework.beans.factory.annotation.Autowired
    com.bootcamp.backend.vehicle.service.CompanyVehicleReservationService reservations;
    @org.springframework.beans.factory.annotation.Autowired
    com.bootcamp.backend.vehicle.service.CompanyVehicleService companyVehicles;
    @org.springframework.beans.factory.annotation.Autowired
    com.bootcamp.backend.request.service.ShipmentService requests;
    @org.springframework.beans.factory.annotation.Autowired com.bootcamp.backend.vehicle.service.CompanyVehicleLoanService loans;
    @org.springframework.beans.factory.annotation.Autowired com.bootcamp.backend.request.service.RegistrationTransactions transactions;
    @org.springframework.beans.factory.annotation.Autowired com.bootcamp.backend.assignment.service.AssignmentCreator creator;
    @jakarta.persistence.PersistenceContext jakarta.persistence.EntityManager em;
    @org.springframework.beans.factory.annotation.Autowired javax.sql.DataSource dataSource;
    String withReturn(long vehicle,String settings) {
        return body(vehicle).replace("\"vehicleId\":"+vehicle,"\"vehicleId\":"+vehicle+",\"returnSettings\":"+settings);
    }
    @Test void returnLookupSupportsIntegerDurationInAnAlreadyProvisionedDatabase() throws Exception {
        executeSql("alter table company_vehicle_loans alter column return_duration_seconds type integer");
        // Simulate a schema provisioned before startup, without retaining plans prepared for the old column type.
        dataSource.unwrap(com.zaxxer.hikari.HikariDataSource.class).getHikariPoolMXBean().softEvictConnections();
        try {
            when(roads.distance(any())).thenReturn(com.bootcamp.backend.common.response.ApiResponse.ok(new RoadRouteService.Distance(100000,List.of(100000L),List.of(7200L))));
            long vehicle=car(true,"CARGO",true);String token=login("hwaju@test.com");
            Res created=post("/api/requests",withReturn(vehicle,"{}"),token);
            assertEquals(201,created.status(),created.body());
            long shipment=scalar("select shipment_id from company_vehicle_reservations where vehicle_id="+vehicle);selectedPlans.add(shipment);
            Res detail=get("/api/requests/"+shipment+"/vehicle-loan",token);
            assertEquals(200,detail.status(),detail.body());
            assertTrue(detail.body().contains("\"durationSeconds\":7200"),detail.body());
        } finally {
            executeSql("alter table company_vehicle_loans alter column return_duration_seconds type bigint");
            dataSource.unwrap(com.zaxxer.hikari.HikariDataSource.class).getHikariPoolMXBean().softEvictConnections();
        }
    }
    @Test void returnConditionsArePersistedWithoutChangingFreightFareAndInvalidDeadlineRollsBack() throws Exception {
        when(roads.distance(any())).thenReturn(com.bootcamp.backend.common.response.ApiResponse.ok(new RoadRouteService.Distance(100000,List.of(100000L),List.of(7200L))));
        String token=login("hwaju@test.com"); long vehicle=car(true,"CARGO",true);
        Res response=post("/api/requests",withReturn(vehicle,"{\"contactName\":\"반납 담당\",\"instructions\":\"3번 주차장\"}"),token);
        assertEquals(201,response.status(),response.body());
        long shipment=scalar("select shipment_id from company_vehicle_reservations where vehicle_id="+vehicle); selectedPlans.add(shipment);
        Res saved=get("/api/requests/"+shipment+"/vehicle-loan",token);
        assertEquals(200,saved.status(),saved.body());
        assertTrue(saved.body().contains("2099-01-01T21:00:00"),saved.body());
        assertTrue(saved.body().contains("반납 담당"),saved.body());
        assertTrue(saved.body().contains("3번 주차장"),saved.body());
        assertEquals(1,scalar("select count(*) from company_vehicle_reservations where shipment_id="+shipment+" and ends_at='2099-01-01 21:00'"));
        long sibling=scalar("select min(shipment_id) from shipments where group_id=(select group_id from shipments where shipment_id="+shipment+")");
        assertEquals(scalar("select estimated_fare from shipments where shipment_id="+sibling),scalar("select estimated_fare from shipments where shipment_id="+shipment));
        Res hidden=get("/api/requests/"+shipment+"/vehicle-loan",login("choi@test.com"));
        assertEquals(200,hidden.status(),hidden.body()); assertFalse(hidden.body().contains("반납 담당"));
        long invalid=car(true,"CARGO",true),before=scalar("select count(*) from shipments");
        assertEquals(400,post("/api/requests",withReturn(invalid,"{\"manualReturnDueAt\":\"2099-01-01T20:59:00\"}"),token).status());
        assertEquals(before,scalar("select count(*) from shipments"));
        long manual=car(true,"CARGO",true);
        Res later=post("/api/requests",withReturn(manual,"{\"manualReturnDueAt\":\"2099-01-01T22:00:00\"}"),token);
        assertEquals(201,later.status(),later.body());
        long id=scalar("select shipment_id from company_vehicle_reservations where vehicle_id="+manual);selectedPlans.add(id);
        assertEquals(1,scalar("select count(*) from company_vehicle_loans where shipment_id="+id+" and automatic_return_at='2099-01-01 21:00' and return_due_at='2099-01-01 22:00'"));
    }
    @Test void companyReturnConfirmationIsSeparateFromCargoCompletionAndProtectsCustody() throws Exception {
        when(roads.distance(any())).thenReturn(com.bootcamp.backend.common.response.ApiResponse.ok(new RoadRouteService.Distance(100000,List.of(100000L),List.of(7200L))));
        String company=login("hwaju@test.com"),driver=login("choi@test.com"); long vehicle=car(true,"CARGO",true);
        Res created=post("/api/requests",withReturn(vehicle,"{}"),company);assertEquals(201,created.status(),created.body());
        long shipment=scalar("select shipment_id from company_vehicle_reservations where vehicle_id="+vehicle);selectedPlans.add(shipment);
        long driverId=scalar("select driver_id from drivers join users using(user_id) where email='choi@test.com'");
        long owner=scalar("select user_id from users where email='hwaju@test.com'");
        long assignment=transactions.write(() -> TestAssignments.create(em,creator,shipment,driverId,vehicle,null,owner,com.bootcamp.backend.assignment.entity.AssignmentStatus.ACCEPTED));
        String endpoint="/api/requests/"+shipment+"/vehicle-loan";
        assertEquals(409,post(endpoint+"/start",null,driver).status());
        Res departed=post("/api/assignments/"+assignment+"/depart",null,driver);assertEquals(200,departed.status(),departed.body());
        assertEquals(1,scalar("select count(*) from company_vehicle_loans where shipment_id="+shipment+" and status='IN_USE' and handed_over_at is not null"));
        assertEquals(200,post("/api/assignments/"+assignment+"/pickup",null,driver).status());
        Res delivered=post("/api/assignments/"+assignment+"/complete","{\"receiverName\":\"테스트 인수자\"}",driver);assertEquals(200,delivered.status(),delivered.body());
        Res confirmed=post("/api/requests/"+shipment+"/confirm",null,company);assertEquals(200,confirmed.status(),confirmed.body());
        assertTrue(reservations.hasOpenReservation(vehicle));
        assertTrue(reservations.conflicts(vehicle,java.time.LocalDateTime.of(2100,1,1,9,0),java.time.LocalDateTime.of(2100,1,1,10,0),-1L));
        assertTrue(get("/api/assignments/vehicle-loans",driver).body().contains("\"shipmentId\":"+shipment));
        assertEquals(403,post(endpoint+"/start",null,company).status());
        assertEquals(403,post(endpoint+"/start",null,login("kim@test.com")).status());
        assertEquals(200,post(endpoint+"/start",null,driver).status());
        assertEquals(200,post(endpoint+"/report",null,driver).status());
        assertEquals(409,post(endpoint+"/report",null,driver).status());
        assertEquals(403,post(endpoint+"/confirm",null,driver).status());
        assertEquals(400,post(endpoint+"/hold","{}",company).status());
        assertEquals(200,post(endpoint+"/hold","{\"reason\":\"열쇠 확인 필요\"}",company).status());
        assertEquals(200,post(endpoint+"/report",null,driver).status());
        Res returned=post(endpoint+"/confirm",null,company);assertEquals(200,returned.status(),returned.body());
        assertTrue(returned.body().contains("RETURNED"),returned.body());
        assertFalse(reservations.hasOpenReservation(vehicle));
        assertFalse(reservations.conflicts(vehicle,java.time.LocalDateTime.of(2100,1,1,9,0),java.time.LocalDateTime.of(2100,1,1,10,0),-1L));
    }
    @BeforeEach void routes() {
        when(roads.fromAddresses(anyList(),anyBoolean())).thenReturn(new RoadRouteService.AddressRoute(
            new RoadRouteService.Distance(100000,List.of(100000L)),
            List.of(new RoadRouteService.Point(37,127),new RoadRouteService.Point(38,128))));
    }
    @Test void deferredVehicleKeepsReturnConditionsAndBindsToTheActualAssignedVehicle() throws Exception {
        when(roads.distance(any())).thenReturn(com.bootcamp.backend.common.response.ApiResponse.ok(new RoadRouteService.Distance(100000,List.of(100000L),List.of(7200L))));
        long vehicle=car(true,"CARGO",true); String token=login("hwaju@test.com");
        String body=withReturn(vehicle,"{\"instructions\":\"나중 지정 조건\"}").replace("\"vehicleId\":"+vehicle,"\"vehicleId\":null,\"deferVehicleSelection\":true");
        Res created=post("/api/requests",body,token);assertEquals(201,created.status(),created.body());
        long shipment=scalar("select max(shipment_id) from shipments where group_id='"+field(created.body(),"groupId")+"'");selectedPlans.add(shipment);
        assertEquals(1,scalar("select count(*) from company_vehicle_loans where shipment_id="+shipment+" and vehicle_id is null and reservation_id is null"));
        long driverId=scalar("select driver_id from drivers join users using(user_id) where email='choi@test.com'");
        long owner=scalar("select user_id from users where email='hwaju@test.com'");
        long assignment=transactions.write(() -> TestAssignments.create(em,creator,shipment,driverId,vehicle,null,owner,com.bootcamp.backend.assignment.entity.AssignmentStatus.PENDING));
        assertEquals(1,scalar("select count(*) from company_vehicle_loans where shipment_id="+shipment+" and vehicle_id="+vehicle+" and shipment_assignment_id="+assignment+" and reservation_id is not null"));
        assertTrue(get("/api/requests/"+shipment+"/vehicle-loan",token).body().contains("나중 지정 조건"));
    }
    @Test void optionalOwnVehicleCancelsOnlyCompanyLoanAndReassignmentCanRestoreTheConditions() throws Exception {
        when(roads.distance(any())).thenReturn(com.bootcamp.backend.common.response.ApiResponse.ok(new RoadRouteService.Distance(100000,List.of(100000L),List.of(7200L))));
        long vehicle=car(true,"CARGO",true);String token=login("hwaju@test.com");
        String body=withReturn(vehicle,"{}").replace("\"vehicleId\":"+vehicle,"\"vehicleId\":"+vehicle+",\"vehicleProvisionType\":\"OPTIONAL\"");
        Res created=post("/api/requests",body,token);assertEquals(201,created.status(),created.body());
        long shipment=scalar("select shipment_id from company_vehicle_reservations where vehicle_id="+vehicle);selectedPlans.add(shipment);
        long driverId=scalar("select driver_id from drivers join users using(user_id) where email='choi@test.com'");
        long own=car(true,"CARGO",true);
        executeSql("update vehicles set owner_type='USER',owner_company_id=null,owner_user_id=(select user_id from drivers where driver_id="+driverId+") where vehicle_id="+own);
        long owner=scalar("select user_id from users where email='hwaju@test.com'");
        long assignment=transactions.write(() -> TestAssignments.create(em,creator,shipment,driverId,own,null,owner,com.bootcamp.backend.assignment.entity.AssignmentStatus.PENDING));
        assertEquals(1,scalar("select count(*) from company_vehicle_loans where shipment_id="+shipment+" and status='CANCELLED'"));
        assertFalse(reservations.hasOpenReservation(vehicle));
        assertTrue(get("/api/requests/"+shipment+"/vehicle-loan",login("choi@test.com")).body().contains("\"data\":null"));
        Res cancel=post("/api/requests/"+shipment+"/assignments/"+assignment+"/cancel","{\"reason\":\"차량 변경 테스트\"}",token);assertEquals(200,cancel.status(),cancel.body());
        transactions.write(() -> TestAssignments.create(em,creator,shipment,driverId,vehicle,null,owner,com.bootcamp.backend.assignment.entity.AssignmentStatus.PENDING));
        assertEquals(1,scalar("select count(*) from company_vehicle_loans where shipment_id="+shipment+" and status='RESERVED' and cancelled_at is null and vehicle_id="+vehicle));
    }
    long car(boolean approved,String type,boolean own) throws Exception {
        try(var c=Ver18Database.get().getPostgresDatabase().getConnection();var s=c.createStatement();var r=s.executeQuery("""
            insert into vehicles(owner_type,owner_company_id,plate_number,vehicle_type,tonnage,status,verification_status,created_at)
            select 'COMPANY',company_id,'%s','%s',5,'AVAILABLE','%s',localtimestamp from companies
            where business_number='%s' returning vehicle_id
            """.formatted(UUID.randomUUID().toString().substring(0,18),type,approved?"APPROVED":"NOT_APPROVED",own?"4567890121":"2208162517"))) {
            assertTrue(r.next()); long id=r.getLong(1); testVehicles.add(id); return id;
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
    long scalar(String sql) throws Exception {
        try(var c=Ver18Database.get().getPostgresDatabase().getConnection();var s=c.createStatement();var r=s.executeQuery(sql)) { assertTrue(r.next());return r.getLong(1); }
    }
    UUID createTwoCompanyPlans(Long firstVehicle,Long secondVehicle) throws Exception {
        String request=P4RoundTripRegistrationTest.request(false,"ONE_WAY",2,
            P4RoundTripRegistrationTest.cargo("납품",0,4,400,"[]"))
            .replaceFirst("\\{","{\"providedVehicleCount\":2,\"providedVehicles\":["
                +"{\"vehicleNumber\":1,\"vehicleId\":"+firstVehicle+",\"deferVehicleSelection\":"+(firstVehicle==null)+"},"
                +"{\"vehicleNumber\":2,\"vehicleId\":"+secondVehicle+",\"deferVehicleSelection\":"+(secondVehicle==null)+"}],");
        Res created=post("/api/requests",request,login("hwaju@test.com"));
        assertEquals(201,created.status(),created.body());
        UUID group=UUID.fromString(field(created.body(),"groupId"));
        selectedPlans.add(scalar("select min(shipment_id) from shipments where group_id='"+group+"'"));
        selectedPlans.add(scalar("select max(shipment_id) from shipments where group_id='"+group+"'"));
        executeSql("update drivers set is_drivable=true where user_id=(select user_id from users where email='choi@test.com')");
        return group;
    }
    @Test void differentReservedCompanyVehiclesStaySeparateThroughListApplyAndSelection() throws Exception {
        long firstVehicle=car(true,"CARGO",true),secondVehicle=car(true,"CARGO",true);
        executeSql("update vehicles set tonnage=8 where vehicle_id="+firstVehicle);
        executeSql("update vehicles set tonnage=11 where vehicle_id="+secondVehicle);
        UUID group=createTwoCompanyPlans(firstVehicle,secondVehicle);
        long first=scalar("select min(shipment_id) from shipments where group_id='"+group+"'");
        long second=scalar("select max(shipment_id) from shipments where group_id='"+group+"'");
        long driverUser=scalar("select user_id from users where email='choi@test.com'");
        var page=openRequests.getOpenList(driverUser,"latest",1,50);
        var rows=page.getContent().stream().filter(r -> group.equals(r.item().shipment().groupId())).toList();
        assertEquals(2,rows.size());
        assertEquals(firstVehicle,rows.stream().filter(r -> r.item().shipment().shipmentId()==first).findFirst().orElseThrow().providedVehicle().vehicleId());
        assertEquals(secondVehicle,rows.stream().filter(r -> r.item().shipment().shipmentId()==second).findFirst().orElseThrow().providedVehicle().vehicleId());
        // A full first page forces the separate countQuery instead of inferring the total from its size.
        assertEquals(page.getTotalElements(),openRequests.getOpenList(driverUser,"latest",1,1).getTotalElements());
        String driver=login("choi@test.com");
        Res listed=get("/api/requests/open?size=50",driver);
        assertEquals(200,listed.status(),listed.body());
        assertTrue(listed.body().contains("\"providedVehicle\":{\"vehicleId\":"+secondVehicle+","));
        Res applied=post("/api/requests/"+second+"/applications",
            "{\"vehicleId\":"+secondVehicle+",\"vehicleUsageType\":\"COMPANY_PROVIDED\"}",driver);
        assertEquals(201,applied.status(),applied.body());
        assertEquals(""+second,field(applied.body(),"shipmentId"));
        var otherDetail=openRequests.getOpenDetail(driverUser,first);
        assertNull(otherDetail.myApplication());
        assertEquals(firstVehicle,otherDetail.vehicleOptions().getFirst().vehicleId());
        assertTrue(otherDetail.eligibility().canApply());
        // Shipper review must not show applicants for the other reserved vehicle.
        Res firstApplicants=get("/api/requests/"+first+"/applications",login("hwaju@test.com"));
        assertEquals(200,firstApplicants.status(),firstApplicants.body());
        assertFalse(firstApplicants.body().contains("\"shipmentApplicationId\":"+field(applied.body(),"shipmentApplicationId")));
        Res firstApplied=post("/api/requests/"+first+"/applications",
            "{\"vehicleId\":"+firstVehicle+",\"vehicleUsageType\":\"COMPANY_PROVIDED\"}",driver);
        assertEquals(201,firstApplied.status(),firstApplied.body());
        executeSql("update drivers set is_drivable=true where user_id=(select user_id from users where email='kim@test.com')");
        Res competing=post("/api/requests/"+second+"/applications",
            "{\"vehicleId\":"+secondVehicle+",\"vehicleUsageType\":\"COMPANY_PROVIDED\"}",login("kim@test.com"));
        assertEquals(201,competing.status(),competing.body());
        Res selected=post("/api/applications/"+field(applied.body(),"shipmentApplicationId")+"/select","{}",login("hwaju@test.com"));
        assertEquals(200,selected.status(),selected.body());
        assertEquals(1,scalar("select count(*) from shipment_assignments where shipment_id="+second+" and vehicle_id="+secondVehicle+" and status='PENDING'"));
        assertEquals(1,scalar("select count(*) from shipments where shipment_id="+first+" and status='REQUESTED'"));
        assertEquals(1,scalar("select count(*) from shipment_applications where shipment_id="+first+" and status='PENDING'"));
        assertEquals(1,scalar("select count(*) from shipment_applications where shipment_application_id="
            +field(competing.body(),"shipmentApplicationId")+" and status='REJECTED'"));
        assertEquals(409,post("/api/applications/"+field(competing.body(),"shipmentApplicationId")+"/select","{}",login("hwaju@test.com")).status());
        var remaining=openRequests.getOpenList(driverUser,"latest",1,50).getContent().stream()
            .filter(r -> group.equals(r.item().shipment().groupId())).toList();
        assertEquals(1,remaining.size());
        assertEquals(first,remaining.getFirst().item().shipment().shipmentId());
        assertEquals(firstVehicle,remaining.getFirst().providedVehicle().vehicleId());
        // A stale click on the filled second request must never apply to the first vehicle instead.
        assertEquals(404,post("/api/requests/"+second+"/applications","{}",driver).status());
    }
    @Test void reservedAndDeferredCompanyPlansAreSeparate() throws Exception {
        long vehicle=car(true,"CARGO",true);
        car(true,"CARGO",true);
        UUID group=createTwoCompanyPlans(vehicle,null);
        var rows=openRequests.getOpenList(null,"latest",1,50).getContent().stream()
            .filter(r -> group.equals(r.item().shipment().groupId())).toList();
        assertEquals(2,rows.size());
        assertEquals(1,rows.stream().filter(r -> r.providedVehicle()!=null).count());
        assertEquals(vehicle,rows.stream().filter(r -> r.providedVehicle()!=null).findFirst().orElseThrow().providedVehicle().vehicleId());
    }
    @Test void identicalDeferredCompanyPlansStillHaveOneRepresentative() throws Exception {
        car(true,"CARGO",true);
        car(true,"CARGO",true);
        UUID group=createTwoCompanyPlans(null,null);
        var rows=openRequests.getOpenList(null,"latest",1,50).getContent().stream()
            .filter(r -> group.equals(r.item().shipment().groupId())).toList();
        assertEquals(1,rows.size());
        assertNull(rows.getFirst().providedVehicle());
        assertEquals(2,rows.getFirst().groupRemaining());
    }
    void executeSql(String sql) throws Exception {
        try(var c=Ver18Database.get().getPostgresDatabase().getConnection();var s=c.createStatement()) { s.executeUpdate(sql); }
    }
    long createPlan(long companyVehicle,String policy,boolean deferred) throws Exception {
        String json=body(companyVehicle).replace("\"vehicleId\":"+companyVehicle+"}","\"vehicleId\":"+(deferred ? "null" : companyVehicle)+",\"vehicleProvisionType\":\""+policy+"\",\"deferVehicleSelection\":"+deferred+"}");
        Res created=post("/api/requests",json,login("hwaju@test.com"));
        assertEquals(201,created.status(),created.body());
        long id=scalar("select max(shipment_id) from shipments where group_id='"+field(created.body(),"groupId")+"'");
        selectedPlans.add(id);
        assertEquals(1,scalar("select count(*) from shipments where shipment_id="+id+" and vehicle_provision_type='"+policy+"'"));
        executeSql("update drivers set is_drivable=true where user_id=(select user_id from users where email='choi@test.com')");
        return id;
    }
    long shipperId() throws Exception { return scalar("select user_id from users where email='hwaju@test.com'"); }
    com.bootcamp.backend.vehicle.service.CompanyVehicleService.Response vehicleState(long id) throws Exception {
        return companyVehicles.list(shipperId()).stream().filter(v -> v.id()==id).findFirst().orElseThrow();
    }
    void pickupPassed(long shipment) throws Exception {
        executeSql("update shipments set requested_at=localtimestamp-interval '1 day',pickup_at=localtimestamp-interval '1 minute',"
                +"delivery_at=localtimestamp+interval '6 hours',delivery_due_at=localtimestamp+interval '8 hours' where shipment_id="+shipment);
        executeSql("update company_vehicle_reservations set starts_at=localtimestamp-interval '3 hours',ends_at=localtimestamp+interval '8 hours' where shipment_id="+shipment);
    }
    @Test void cancellationReleasesOccupancyButKeepsOriginalDetailsAndVehicleHistory() throws Exception {
        long vehicle=car(true,"CARGO",true),shipment=createPlan(vehicle,"COMPANY_PROVIDED",false);
        long owner=shipperId();
        var before=requests.getDetail(owner,shipment);
        assertTrue(before.providedVehicle().active());
        assertTrue(vehicleState(vehicle).busy());
        Res cancelled=post("/api/requests/"+shipment+"/cancel","{\"reason\":\"예약 해제 테스트\"}",login("hwaju@test.com"));
        assertEquals(200,cancelled.status(),cancelled.body());
        var after=requests.getDetail(owner,shipment);
        assertFalse(after.providedVehicle().active());
        assertEquals(vehicle,after.providedVehicle().vehicleId());
        assertEquals(before.cargoItems(),after.cargoItems());
        assertEquals(before.stops(),after.stops());
        assertEquals(before.shipment().pickupAddress(),after.shipment().pickupAddress());
        assertEquals(before.shipment().pickupAt(),after.shipment().pickupAt());
        assertEquals(before.shipment().estimatedFare(),after.shipment().estimatedFare());
        assertEquals("AVAILABLE",vehicleState(vehicle).status());
        assertFalse(vehicleState(vehicle).busy());
        assertEquals(1,scalar("select count(*) from company_vehicle_reservations where shipment_id="+shipment));
        Res reused=post("/api/requests",body(vehicle),login("hwaju@test.com"));
        assertEquals(201,reused.status(),reused.body());
        assertFalse(requests.getDetail(owner,shipment).providedVehicle().active());
    }
    @Test void expiredUnassignedRequestReleasesSelectionAndEditingWhileHistoryAndCopyRemain() throws Exception {
        long vehicle=car(true,"CARGO",true);
        String plate="강원99바%04d".formatted(vehicle%10000);
        executeSql("update vehicles set plate_number='"+plate+"' where vehicle_id="+vehicle);
        long shipment=createPlan(vehicle,"COMPANY_PROVIDED",false),owner=shipperId();
        assertTrue(vehicleState(vehicle).busy());
        var update=new com.bootcamp.backend.vehicle.service.CompanyVehicleService.Request(plate,
                com.bootcamp.backend.vehicle.entity.VehicleType.CARGO,java.math.BigDecimal.valueOf(5),
                com.bootcamp.backend.vehicle.entity.VehicleStatus.AVAILABLE,null);
        var blocked=assertThrows(com.bootcamp.backend.common.exception.BusinessException.class,() -> companyVehicles.update(owner,vehicle,update));
        assertEquals(org.springframework.http.HttpStatus.CONFLICT,blocked.getStatus());
        pickupPassed(shipment);
        var historical=requests.getDetail(owner,shipment);
        assertEquals(com.bootcamp.backend.request.entity.ShipmentStatus.REQUESTED,historical.shipment().status());
        assertEquals(vehicle,historical.providedVehicle().vehicleId());
        assertFalse(historical.providedVehicle().active());
        assertEquals("AVAILABLE",vehicleState(vehicle).status());
        assertFalse(vehicleState(vehicle).busy());
        assertNotNull(companyVehicles.update(owner,vehicle,update));
        String newBody=body(vehicle)
                .replace("2099-01-01T09:00:00",java.time.LocalDateTime.now().plusHours(4).toString())
                .replace("2099-01-01T18:00:00",java.time.LocalDateTime.now().plusHours(8).toString())
                .replace("2099-01-01T20:00:00",java.time.LocalDateTime.now().plusHours(10).toString());
        String token=login("hwaju@test.com");
        Res available=post("/api/companies/me/vehicles/available",newBody,token);
        assertEquals(200,available.status(),available.body());
        assertTrue(available.body().contains("\"id\":"+vehicle+","));
        when(roads.distance(any())).thenReturn(com.bootcamp.backend.common.response.ApiResponse.ok(
                new RoadRouteService.Distance(100000,List.of(100000L))));
        Res copied=post("/api/requests",newBody.replaceFirst("\\{","{\"sourceShipmentId\":"+shipment+","),token);
        assertEquals(201,copied.status(),copied.body());
        long newShipment=scalar("select max(shipment_id) from shipments where group_id='"+field(copied.body(),"groupId")+"'");
        selectedPlans.add(newShipment);
        assertTrue(reservations.forShipment(newShipment).orElseThrow().active());
        assertTrue(vehicleState(vehicle).busy());
        var afterCopy=requests.getDetail(owner,shipment);
        assertFalse(afterCopy.providedVehicle().active());
        assertEquals(historical.cargoItems(),afterCopy.cargoItems());
        assertEquals(historical.shipment(),afterCopy.shipment());
        assertEquals(1,scalar("select count(*) from company_vehicle_reservations where shipment_id="+shipment));
    }
    @Test void passingPickupDoesNotReleaseAnAssignedVehicle() throws Exception {
        long vehicle=car(true,"CARGO",true),shipment=createPlan(vehicle,"COMPANY_PROVIDED",false);
        Res applied=post("/api/requests/"+shipment+"/applications","{\"vehicleUsageType\":\"COMPANY_PROVIDED\",\"vehicleId\":"+vehicle+"}",login("choi@test.com"));
        assertEquals(201,applied.status(),applied.body());
        Res selected=post("/api/applications/"+field(applied.body(),"shipmentApplicationId")+"/select","{}",login("hwaju@test.com"));
        assertEquals(200,selected.status(),selected.body());
        pickupPassed(shipment);
        assertTrue(reservations.forShipment(shipment).orElseThrow().active());
        assertTrue(vehicleState(vehicle).busy());
        assertTrue(reservations.conflicts(vehicle,java.time.LocalDateTime.now().plusHours(4),
                java.time.LocalDateTime.now().plusHours(7),-1L));
    }
    @Test void optionalOwnVehicleChoicePersistsAndReleasesCompanyReservationOnlyWhenSelected() throws Exception {
        long companyVehicle=car(true,"CARGO",true);
        long own=car(true,"CARGO",true);
        executeSql("update vehicles set owner_type='USER',owner_company_id=null,owner_user_id=(select user_id from users where email='choi@test.com') where vehicle_id="+own);
        long shipment=createPlan(companyVehicle,"OPTIONAL",false);
        String driver=login("choi@test.com"),shipper=login("hwaju@test.com");
        long driverUser=scalar("select user_id from users where email='choi@test.com'");
        var detailBefore=openRequests.getOpenDetail(driverUser,shipment);
        assertEquals(2,detailBefore.vehicleOptions().size());
        var ownOption=detailBefore.vehicleOptions().stream().filter(o -> o.vehicleUsageType()==com.bootcamp.backend.assignment.entity.VehicleUsageType.DRIVER_PROVIDED).findFirst().orElseThrow();
        var companyOption=detailBefore.vehicleOptions().stream().filter(o -> o.vehicleUsageType()==com.bootcamp.backend.assignment.entity.VehicleUsageType.COMPANY_PROVIDED).findFirst().orElseThrow();
        assertTrue(ownOption.eligibility().canApply());
        assertTrue(companyOption.eligibility().canApply());
        assertEquals(companyVehicle,companyOption.vehicleId());
        assertNotEquals(companyVehicle,ownOption.vehicleId());
        Res applied=post("/api/requests/"+shipment+"/applications","{\"vehicleId\":"+own+",\"vehicleUsageType\":\"DRIVER_PROVIDED\"}",driver);
        assertEquals(201,applied.status(),applied.body());
        assertEquals("DRIVER_PROVIDED",field(applied.body(),"vehicleUsageType"));
        var detailAfter=openRequests.getOpenDetail(driverUser,shipment);
        assertEquals(com.bootcamp.backend.assignment.entity.VehicleUsageType.DRIVER_PROVIDED,detailAfter.myApplication().vehicleUsageType());
        assertEquals(own,detailAfter.myApplication().vehicleId());
        assertEquals(own,detailAfter.vehicleOptions().stream().filter(o -> o.vehicleUsageType()==com.bootcamp.backend.assignment.entity.VehicleUsageType.DRIVER_PROVIDED).findFirst().orElseThrow().vehicleId());
        assertTrue(detailAfter.vehicleOptions().stream().noneMatch(o -> o.eligibility().canApply()));
        assertEquals(1,scalar("select count(*) from company_vehicle_reservations where shipment_id="+shipment));
        Res badSwitch=post("/api/applications/"+field(applied.body(),"shipmentApplicationId")+"/select","{\"vehicleId\":"+companyVehicle+"}",shipper);
        assertEquals(400,badSwitch.status(),badSwitch.body());
        Res selected=post("/api/applications/"+field(applied.body(),"shipmentApplicationId")+"/select","{}",shipper);
        assertEquals(200,selected.status(),selected.body());
        assertEquals(0,scalar("select count(*) from company_vehicle_reservations where shipment_id="+shipment));
        assertEquals(1,scalar("select count(*) from shipment_assignments where shipment_id="+shipment+" and vehicle_id="+own));
    }
    @Test void deferredMandatoryCompanyVehicleIsAssignedAndReservedAtSelection() throws Exception {
        long vehicle=car(true,"CARGO",true);
        long shipment=createPlan(vehicle,"COMPANY_PROVIDED",true);
        String driver=login("choi@test.com"),shipper=login("hwaju@test.com");
        var detailBefore=openRequests.getOpenDetail(scalar("select user_id from users where email='choi@test.com'"),shipment);
        assertEquals(1,detailBefore.vehicleOptions().size());
        assertEquals(com.bootcamp.backend.assignment.entity.VehicleUsageType.COMPANY_PROVIDED,detailBefore.vehicleOptions().getFirst().vehicleUsageType());
        assertTrue(detailBefore.vehicleOptions().getFirst().eligibility().hasSuitableVehicle());
        Res wrong=post("/api/requests/"+shipment+"/applications","{\"vehicleUsageType\":\"DRIVER_PROVIDED\"}",driver);
        assertEquals(400,wrong.status(),wrong.body());
        assertEquals(0,scalar("select count(*) from company_vehicle_reservations where shipment_id="+shipment));
        Res applied=post("/api/requests/"+shipment+"/applications","{\"vehicleId\":"+vehicle+",\"vehicleUsageType\":\"COMPANY_PROVIDED\"}",driver);
        assertEquals(201,applied.status(),applied.body());
        Res selected=post("/api/applications/"+field(applied.body(),"shipmentApplicationId")+"/select","{}",shipper);
        assertEquals(200,selected.status(),selected.body());
        assertEquals(1,scalar("select count(*) from company_vehicle_reservations where shipment_id="+shipment+" and vehicle_id="+vehicle));
        Res detail=get("/api/requests/open/"+shipment,driver);
        assertEquals(200,detail.status(),detail.body());
        assertTrue(detail.body().contains("\"providedVehicle\":{\"vehicleId\":"+vehicle));
    }
    @Test void missingVehicleCannotSilentlyCreateCompanyPolicyWithoutReservation() throws Exception {
        long vehicle=car(true,"CARGO",true);
        String token=login("hwaju@test.com");
        long before=scalar("select count(*) from shipments");
        String missing=body(vehicle).replace("\"vehicleId\":"+vehicle,"\"vehicleId\":null");
        Res rejected=post("/api/requests",missing,token);
        assertEquals(400,rejected.status(),rejected.body());
        assertEquals(before,scalar("select count(*) from shipments"));
        assertEquals(0,scalar("select count(*) from company_vehicle_reservations where vehicle_id="+vehicle));
        Res conflicting=post("/api/requests",body(vehicle).replace("\"vehicleId\":"+vehicle,
                "\"vehicleId\":"+vehicle+",\"deferVehicleSelection\":true"),token);
        assertEquals(400,conflicting.status(),conflicting.body());
        assertEquals(before,scalar("select count(*) from shipments"));
    }
    @Test void refreshedQuoteKeepsSelectedSecondPlanVehicleReservation() throws Exception {
        long vehicle=car(true,"CARGO",true);
        String token=login("hwaju@test.com");
        Res route=post("/api/requests/road-distance","""
            {"addresses":["경기 평택시 포승읍 평택항로 100","서울 성동구 성수이로 50"],"roundTrip":false}
            """,token);
        assertEquals(200,route.status(),route.body());
        String cargo=P4RoundTripRegistrationTest.cargo("납품",0,4,400,"[]");
        String quoteBody="""
            {"routeId":"%s","pricing":{"requiredTonnage":5,"requiredVehicleType":"CARGO",
              "cargoTemperature":"AMBIENT","vehicleCount":2,"fragile":false,"urgent":false},"cargoItems":[%s]}
            """.formatted(field(route.body(),"routeId"),cargo);
        Res initial=post("/api/requests/quotes",quoteBody,token);
        Res refreshed=post("/api/requests/quotes",quoteBody,token);
        assertEquals(200,initial.status(),initial.body());
        assertEquals(200,refreshed.status(),refreshed.body());
        assertNotEquals(field(initial.body(),"quoteId"),field(refreshed.body(),"quoteId"));
        Res created=post("/api/requests",body(vehicle).replaceFirst("\\{",
                "{\"quoteId\":\""+field(refreshed.body(),"quoteId")+"\","),token);
        assertEquals(201,created.status(),created.body());
        long second=scalar("select max(shipment_id) from shipments where group_id='"+field(created.body(),"groupId")+"'");
        selectedPlans.add(second);
        assertEquals(1,scalar("select count(*) from company_vehicle_reservations where shipment_id="+second+" and vehicle_id="+vehicle));
    }
    @Test void driverRequiredRequestRejectsCompanyUsage() throws Exception {
        long company=car(true,"CARGO",true);
        long second=createPlan(company,"OPTIONAL",false);
        long first=scalar("select min(shipment_id) from shipments where group_id=(select group_id from shipments where shipment_id="+second+")");
        var detail=openRequests.getOpenDetail(scalar("select user_id from users where email='choi@test.com'"),first);
        assertEquals(1,detail.vehicleOptions().size());
        assertEquals(com.bootcamp.backend.assignment.entity.VehicleUsageType.DRIVER_PROVIDED,detail.vehicleOptions().getFirst().vehicleUsageType());
        Res wrong=post("/api/requests/"+first+"/applications","{\"vehicleUsageType\":\"COMPANY_PROVIDED\"}",login("choi@test.com"));
        assertEquals(400,wrong.status(),wrong.body());
        assertEquals(0,scalar("select count(*) from shipment_applications where shipment_id="+first));
    }
    @Test void optionalCompanyChoiceCannotUseForeignVehicle() throws Exception {
        long vehicle=car(true,"CARGO",true),foreign=car(true,"CARGO",false);
        long shipment=createPlan(vehicle,"OPTIONAL",false);
        String driver=login("choi@test.com");
        Res wrong=post("/api/requests/"+shipment+"/applications","{\"vehicleId\":"+foreign+",\"vehicleUsageType\":\"COMPANY_PROVIDED\"}",driver);
        assertEquals(400,wrong.status(),wrong.body());
        Res good=post("/api/requests/"+shipment+"/applications","{\"vehicleUsageType\":\"COMPANY_PROVIDED\"}",driver);
        assertEquals(201,good.status(),good.body());
        assertEquals("COMPANY_PROVIDED",field(good.body(),"vehicleUsageType"));
    }
    @Test void optionalDetailKeepsUnavailableOwnVehicleChoice() throws Exception {
        long vehicle=car(true,"CARGO",true);
        executeSql("update vehicles set tonnage=8 where vehicle_id="+vehicle);
        long shipment=createPlan(vehicle,"OPTIONAL",false);
        executeSql("update shipments set required_tonnage=8 where shipment_id="+shipment);
        // Kim's seeded 5t car cannot satisfy this 8t request; the company's 8t car still can.
        long driverUser=scalar("select user_id from users where email='kim@test.com'");
        var detail=openRequests.getOpenDetail(driverUser,shipment);
        assertEquals(2,detail.vehicleOptions().size());
        var own=detail.vehicleOptions().stream().filter(o -> o.vehicleUsageType()==com.bootcamp.backend.assignment.entity.VehicleUsageType.DRIVER_PROVIDED).findFirst().orElseThrow();
        var company=detail.vehicleOptions().stream().filter(o -> o.vehicleUsageType()==com.bootcamp.backend.assignment.entity.VehicleUsageType.COMPANY_PROVIDED).findFirst().orElseThrow();
        assertFalse(own.eligibility().hasSuitableVehicle());
        assertNull(own.vehicleId());
        assertTrue(company.eligibility().hasSuitableVehicle());
        assertEquals(vehicle,company.vehicleId());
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
