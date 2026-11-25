package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import com.bootcamp.backend.request.service.RoadRouteService;
import com.bootcamp.backend.support.Ver18SpringTest;

/** 실제 PostgreSQL·HTTP로 저온 차종 등록, 견적, 예약, 지원, 선정, 수락을 검증한다. 도로 응답만 대체한다. */
class VehicleTemperatureIntegrationTest extends Ver18SpringTest {
    @MockitoBean RoadRouteService roads;
    @Autowired JdbcTemplate jdbc;
    private static final AtomicInteger PLATE = new AtomicInteger(9500);
    private final List<Long> shipments = new ArrayList<>();
    private final List<Long> vehicles = new ArrayList<>();
    private String shipper;
    private String driver;
    private boolean previousDrivable;

    @BeforeEach void prepare() throws Exception {
        shipper = login("hwaju@test.com");
        driver = login("choi@test.com");
        previousDrivable = jdbc.queryForObject("select is_drivable from drivers d join users u on u.user_id=d.user_id where u.email='choi@test.com'", Boolean.class);
        jdbc.update("update drivers set is_drivable=true where user_id=(select user_id from users where email='choi@test.com')");
        when(roads.fromAddresses(anyList(),anyBoolean())).thenReturn(new RoadRouteService.AddressRoute(
            new RoadRouteService.Distance(100000,List.of(100000L),List.of(7200L)),
            List.of(new RoadRouteService.Point(37,127),new RoadRouteService.Point(38,128))));
    }

    @AfterEach void cleanup() {
        for (long id : shipments) {
            jdbc.update("update shipment_assignments set status='CANCELLED',ended_at=localtimestamp,cancellation_reason='test cleanup' where shipment_id=? and status in ('PENDING','ACCEPTED')",id);
            jdbc.update("update shipments set status='CANCELLED' where shipment_id=?",id);
        }
        for (long id : vehicles) jdbc.update("update vehicles set status='INACTIVE' where vehicle_id=?",id);
        jdbc.update("update drivers set is_drivable=? where user_id=(select user_id from users where email='choi@test.com')",previousDrivable);
    }

    private long companyCar(String type) throws Exception {
        Res created = post("/api/companies/me/vehicles", """
            {"plate":"경기80바%s","type":"%s","tonnage":5,"status":"AVAILABLE"}
            """.formatted(PLATE.incrementAndGet(),type),shipper);
        assertEquals(201,created.status(),created.body());
        long id = Long.parseLong(field(created.body(),"id"));
        vehicles.add(id);
        assertEquals(200,post("/api/companies/me/vehicles/"+id+"/approve",null,shipper).status());
        return id;
    }

    private String body(String temperature, String type) {
        return P4RoundTripRegistrationTest.request(false,"ONE_WAY",1,
            P4RoundTripRegistrationTest.cargo("저온 화물",0,4,400,"[]"))
            .replace("\"cargoTemperature\":\"AMBIENT\"","\"cargoTemperature\":\""+temperature+"\"")
            .replace("\"requiredVehicleType\":\"CARGO\"","\"requiredVehicleType\":"+(type==null?"null":"\""+type+"\""));
    }

    private long create(String body) throws Exception {
        Res created = post("/api/requests",body,shipper);
        assertEquals(201,created.status(),created.body());
        long id = Long.parseLong(field(created.body(),"shipmentId"));
        shipments.add(id);
        return id;
    }

    @ParameterizedTest @CsvSource({"CHILLED,REFRIGERATED_WING_BODY,REFRIGERATED_WING_BODY","FROZEN,FREEZER_WING_BODY,FREEZER_WING_BODY",
        "CHILLED,DUAL_TEMP_BOX,REFRIGERATED","FROZEN,DUAL_TEMP_BOX,FREEZER",
        "CHILLED,DUAL_TEMP_WING_BODY,REFRIGERATED_WING_BODY","FROZEN,DUAL_TEMP_WING_BODY,FREEZER_WING_BODY"})
    void 신규_차종은_견적부터_회사차량_예약과_배차수락까지_연결된다(String temperature,String type,String requiredType) throws Exception {
        long vehicle = companyCar(type);
        Res route = post("/api/requests/road-distance","""
            {"addresses":["경기 평택시 포승읍 평택항로 100","서울 성동구 성수이로 50"],"roundTrip":false}
            """,shipper);
        assertEquals(200,route.status(),route.body());
        String cargo = P4RoundTripRegistrationTest.cargo("저온 화물",0,4,400,"[]");
        Res quote = post("/api/requests/quotes","""
            {"routeId":"%s","pricing":{"requiredTonnage":5,"requiredVehicleType":"%s",
             "cargoTemperature":"%s","vehicleCount":1,"fragile":false,"urgent":false},"cargoItems":[%s]}
            """.formatted(field(route.body(),"routeId"),requiredType,temperature,cargo),shipper);
        assertEquals(200,quote.status(),quote.body());
        assertEquals("30000",field(quote.body(),"vehicleFee"));
        assertEquals("20000",field(quote.body(),"cargoFee"));
        assertEquals("350000",field(quote.body(),"total"));
        String request = body(temperature,requiredType).replaceFirst("\\{", "{\"quoteId\":\""+field(quote.body(),"quoteId")
            +"\",\"providedVehicleCount\":1,\"providedVehicles\":[{\"vehicleNumber\":1,\"vehicleId\":"+vehicle+"}],");
        long shipment = create(request);
        assertEquals(vehicle,jdbc.queryForObject("select vehicle_id from company_vehicle_reservations where shipment_id=?",Long.class,shipment));
        Res applied = post("/api/requests/"+shipment+"/applications",
            "{\"vehicleId\":"+vehicle+",\"vehicleUsageType\":\"COMPANY_PROVIDED\"}",driver);
        assertEquals(201,applied.status(),applied.body());
        Res selected = post("/api/applications/"+field(applied.body(),"shipmentApplicationId")+"/select","{}",shipper);
        assertEquals(200,selected.status(),selected.body());
        Res accepted = post("/api/assignments/"+field(selected.body(),"shipmentAssignmentId")+"/accept",null,driver);
        assertEquals(200,accepted.status(),accepted.body());
    }

    @Test void 기존_승인차량의_온도기능을_겸용으로_수정하면_재승인_후_두온도에_사용할수있다() throws Exception {
        long id=companyCar("WING_BODY");
        String plate=jdbc.queryForObject("select plate_number from vehicles where vehicle_id=?",String.class,id);
        Res changed=request("PUT","/api/companies/me/vehicles/"+id,
            "{\"plate\":\""+plate+"\",\"type\":\"DUAL_TEMP_WING_BODY\",\"tonnage\":5,\"status\":\"AVAILABLE\"}",
            "Authorization","Bearer "+shipper);
        assertEquals(200,changed.status(),changed.body());
        assertEquals("NOT_APPROVED",field(changed.body(),"verificationStatus"));
        assertEquals(1,jdbc.queryForObject("select count(*) from vehicles where vehicle_id=? and verified_at is null and verified_by_user_id is null",Integer.class,id));
        for(String temperature:List.of("CHILLED","FROZEN")) {
            String conditions="{\"pickupAt\":\"2099-01-01T09:00:00\",\"cargoTemperature\":\""+temperature+"\",\"requiredTonnage\":5}";
            Res before=post("/api/companies/me/vehicles/available",conditions,shipper);
            assertEquals(200,before.status(),before.body());
            assertFalse(before.body().contains("\"id\":"+id+","),before.body());
        }
        assertEquals(200,post("/api/companies/me/vehicles/"+id+"/approve",null,shipper).status());
        for(String temperature:List.of("CHILLED","FROZEN")) {
            Res available=post("/api/companies/me/vehicles/available",
                "{\"pickupAt\":\"2099-01-01T09:00:00\",\"cargoTemperature\":\""+temperature+"\",\"requiredTonnage\":5}",shipper);
            assertEquals(200,available.status(),available.body());
            assertTrue(available.body().contains("\"id\":"+id+","),available.body());
        }
        // 실제 차량 전용 코드를 운송 요청에 쓰면 DB 오류 대신 400으로 거절한다.
        assertEquals(400,post("/api/requests",body("CHILLED","DUAL_TEMP_WING_BODY"),shipper).status());
    }

    @Test void 냉장_무관은_반대온도_예약과_지원을_막고_선정과_수락때도_재검사한다() throws Exception {
        long wrong = companyCar("FREEZER_WING_BODY");
        long right = companyCar("REFRIGERATED_WING_BODY");
        String conditions="{\"pickupAt\":\"2099-01-01T09:00:00\",\"cargoTemperature\":\"CHILLED\",\"requiredTonnage\":5}";
        Res available=post("/api/companies/me/vehicles/available",conditions,shipper);
        assertEquals(200,available.status(),available.body());
        assertTrue(available.body().contains("\"id\":"+right+","),available.body());
        assertFalse(available.body().contains("\"id\":"+wrong+","),available.body());
        String incompatible=body("CHILLED",null).replaceFirst("\\{",
            "{\"providedVehicleCount\":1,\"providedVehicles\":[{\"vehicleNumber\":1,\"vehicleId\":"+wrong+"}],");
        assertEquals(400,post("/api/requests",incompatible,shipper).status());
        // 같은 차들을 본인 차량으로 전환하여 회사 차량 검사와 기사 본인 차량 검사를 각각 확인한다.
        jdbc.update("update vehicles set owner_type='USER',owner_company_id=null,owner_user_id=(select user_id from users where email='choi@test.com') where vehicle_id in (?,?)",wrong,right);
        long shipment=create(body("CHILLED",null));
        assertEquals(400,post("/api/requests/"+shipment+"/applications","{\"vehicleId\":"+wrong+",\"vehicleUsageType\":\"DRIVER_PROVIDED\"}",driver).status());
        Res applied=post("/api/requests/"+shipment+"/applications","{\"vehicleId\":"+right+",\"vehicleUsageType\":\"DRIVER_PROVIDED\"}",driver);
        assertEquals(201,applied.status(),applied.body());
        String select="/api/applications/"+field(applied.body(),"shipmentApplicationId")+"/select";
        jdbc.update("update vehicles set vehicle_type='FREEZER_WING_BODY' where vehicle_id=?",right);
        assertEquals(400,post(select,"{}",shipper).status());
        jdbc.update("update vehicles set vehicle_type='REFRIGERATED_WING_BODY' where vehicle_id=?",right);
        Res selected=post(select,"{}",shipper);
        assertEquals(200,selected.status(),selected.body());
        String accept="/api/assignments/"+field(selected.body(),"shipmentAssignmentId")+"/accept";
        jdbc.update("update vehicles set vehicle_type='FREEZER_WING_BODY' where vehicle_id=?",right);
        assertEquals(400,post(accept,null,driver).status());
        jdbc.update("update vehicles set vehicle_type='REFRIGERATED_WING_BODY' where vehicle_id=?",right);
        assertEquals(200,post(accept,null,driver).status());
    }

    @Test void API는_냉장냉동_무관을_허용하고_잘못된_온도차종_조합을_400으로_거절한다() throws Exception {
        long chilled=create(body("CHILLED",null));
        long frozen=create(body("FROZEN",null));
        assertEquals(350000,jdbc.queryForObject("select estimated_fare from shipments where shipment_id=?",Integer.class,chilled));
        assertEquals(350000,jdbc.queryForObject("select estimated_fare from shipments where shipment_id=?",Integer.class,frozen));
        for (String type : List.of("CARGO","BOX","WING_BODY","FREEZER","FREEZER_WING_BODY")) {
            assertEquals(400,post("/api/requests",body("CHILLED",type),shipper).status());
        }
        Res invalid=post("/api/requests/estimate","{\"distanceKm\":100,\"requiredTonnage\":5,\"cargoTemperature\":\"FROZEN\",\"requiredVehicleType\":\"REFRIGERATED_WING_BODY\"}",null);
        assertEquals(400,invalid.status(),invalid.body());
    }
}
