package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.*;
import java.sql.*;
import org.junit.jupiter.api.Test;
import com.bootcamp.backend.support.*;

class CompanyVehicleIntegrationTest extends Ver18SpringTest {
    private static final String API="/api/companies/me/vehicles";
    @Test void vehicleScheduleEnforcesOwnershipAndRangeAndReturnsAnEmptyCalendar() throws Exception {
        String token=login("hwaju@test.com");
        Res created=post(API,body("경기80바9133","AVAILABLE","null"),token);
        assertEquals(201,created.status(),created.body());
        String id=field(created.body(),"id");
        String path=API+"/"+id+"/schedule?from=2030-01-01&to=2030-01-08";
        Res empty=get(path,token);
        assertEquals(200,empty.status(),empty.body());
        assertTrue(empty.body().contains("\"data\":[]"),empty.body());
        assertEquals(403,get(path,login("choi@test.com")).status());
        assertEquals(404,get(API+"/"+number("select vehicle_id from vehicles where plate_number='경기12바3456'")+"/schedule?from=2030-01-01&to=2030-01-08",token).status());
        assertEquals(400,get(API+"/"+id+"/schedule?from=2030-01-08&to=2030-01-01",token).status());
        assertEquals(400,get(API+"/"+id+"/schedule?from=2030-01-01&to=2031-01-01",token).status());
    }
    String body(String plate, String status, String member) {
        return "{\"plate\":\""+plate+"\",\"type\":\"CARGO\",\"tonnage\":2.5,\"status\":\""+status+"\",\"driverMemberId\":"+member+"}";
    }
    Connection db() throws Exception { return Ver18Database.get().getPostgresDatabase().getConnection(); }
    long number(String sql) throws Exception {
        try(var c=db();var s=c.createStatement();var r=s.executeQuery(sql)) { assertTrue(r.next()); return r.getLong(1); }
    }
    Res put(String id,String body,String token) throws Exception {
        return request("PUT",API+"/"+id,body,"Authorization","Bearer "+token);
    }
    @Test void manualRegistrationPersistsAndCanBeUpdatedWithoutAutoApproval() throws Exception {
        String token=login("hwaju@test.com");
        Res created=post(API,body("경기 80바 9123","AVAILABLE","null"),token);
        assertEquals(201,created.status(),created.body());
        String id=field(created.body(),"id");
        assertEquals("NOT_APPROVED",field(created.body(),"verificationStatus"));
        assertEquals("",field(created.body(),"driver"));
        assertTrue(get(API,token).body().contains("경기80바9123"));
        assertEquals(409,post(API,body("경기80바9123","AVAILABLE","null"),token).status());
        Res updated=put(id,body("경기80바9123","MAINTENANCE","null"),token);
        assertEquals(200,updated.status(),updated.body());
        assertEquals("MAINTENANCE",field(updated.body(),"status"));
        assertEquals(1,number("select count(*) from vehicles where vehicle_id="+id+" and status='MAINTENANCE' and owner_type='COMPANY' and verification_status='NOT_APPROVED'"));
        Res available=put(id,body("경기80바9123","AVAILABLE","null"),token);
        assertEquals(200,available.status(),available.body());
        assertEquals("AVAILABLE",field(available.body(),"status"));
        assertEquals(1,number("select count(*) from vehicles where vehicle_id="+id+" and status='AVAILABLE' and verification_status='NOT_APPROVED'"));
        assertEquals(400,post(API,body("경기80바9124","IN_USE","null"),token).status());
    }
    @Test void companyAdminCanTemporarilyApproveOwnVehicleWithoutChangingMaintenanceStatus() throws Exception {
        String token=login("hwaju@test.com");
        Res created=post(API,body("경기80바9130","MAINTENANCE","null"),token);
        assertEquals(201,created.status(),created.body());
        String id=field(created.body(),"id");
        assertEquals(403,post(API+"/"+id+"/approve",null,login("choi@test.com")).status());
        assertEquals(403,post(API+"/"+id+"/approve",null,login("park@test.com")).status());
        long foreign=number("select vehicle_id from vehicles where plate_number='경기12바3456'");
        assertEquals(404,post(API+"/"+foreign+"/approve",null,token).status());
        Res approved=post(API+"/"+id+"/approve",null,token);
        assertEquals(200,approved.status(),approved.body());
        assertEquals("APPROVED",field(approved.body(),"verificationStatus"));
        assertEquals("MAINTENANCE",field(approved.body(),"status"));
        assertEquals(1,number("select count(*) from vehicles where vehicle_id="+id+" and verification_status='APPROVED' and verified_at is not null and verified_by_user_id=(select user_id from users where email='hwaju@test.com')"));
        assertEquals(200,post(API+"/"+id+"/approve",null,token).status());
        String conditions="{\"pickupAt\":\"2030-01-01T09:00:00\",\"requiredTonnage\":2.5,\"tripType\":\"ONE_WAY\"}";
        Res maintenance=post(API+"/available",conditions,token);
        assertEquals(200,maintenance.status(),maintenance.body());
        assertFalse(maintenance.body().contains("\"id\":"+id+","));
        assertEquals(200,put(id,body("경기80바9130","AVAILABLE","null"),token).status());
        Res available=post(API+"/available",conditions,token);
        assertEquals(200,available.status(),available.body());
        assertTrue(available.body().contains("\"id\":"+id+","));
    }
    @Test void optionalVehiclePhotoPersistsAndCanBeRetainedOrRemoved() throws Exception {
        String token=login("hwaju@test.com");
        var bytes=new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(new java.awt.image.BufferedImage(8,8,java.awt.image.BufferedImage.TYPE_INT_RGB),"png",bytes);
        String image="data:image/png;base64,"+java.util.Base64.getEncoder().encodeToString(bytes.toByteArray());
        String json=body("경기80바9131","AVAILABLE","null");
        Res created=post(API,json.replaceFirst("\\{","{\"photoData\":\""+image+"\","),token);
        assertEquals(201,created.status(),created.body());
        String id=field(created.body(),"id");
        assertEquals(API+"/"+id+"/image",field(created.body(),"imageUrl"));
        assertEquals(200,get(API+"/"+id+"/image",token).status());
        assertEquals(403,get(API+"/"+id+"/image",login("park@test.com")).status());
        long foreign=number("select vehicle_id from vehicles where plate_number='경기12바3456'");
        assertEquals(404,get(API+"/"+foreign+"/image",token).status());
        assertEquals(200,put(id,json,token).status());
        assertEquals(1,number("select count(*) from company_vehicle_photos where vehicle_id="+id+" and octet_length(image_bytes)>0"));
        Res removed=put(id,json.replaceFirst("\\{","{\"photoData\":\"\","),token);
        assertEquals(200,removed.status(),removed.body());
        assertEquals(404,get(API+"/"+id+"/image",token).status());
        Res invalid=post(API,body("경기80바9132","AVAILABLE","null").replaceFirst("\\{","{\"photoData\":\"data:image/png;base64,YmFk\","),token);
        assertEquals(400,invalid.status(),invalid.body());
        assertEquals(0,number("select count(*) from vehicles where plate_number='경기80바9132'"));
    }
    @Test void companyScopeIsEnforced() throws Exception {
        String owner=login("hwaju@test.com");
        assertEquals(403,get(API,login("choi@test.com")).status());
        assertEquals(403,get(API,login("park@test.com")).status());
        long foreignVehicle=number("select vehicle_id from vehicles where plate_number='경기12바3456'");
        assertEquals(404,put(""+foreignVehicle,body("경기12바3456","AVAILABLE","null"),owner).status());

    }
    @Test void currentDriverComesFromTransportNotStandingAssignment() throws Exception {
        String token=login("hwaju@test.com");
        long member;
        try(var c=db();var s=c.createStatement()) {
            try(var r=s.executeQuery("""
                insert into company_members(user_id,company_id,affiliation_type,status,requested_at,approved_at,joined_at)
                select u.user_id,c.company_id,'DIRECT','ACTIVE',localtimestamp,localtimestamp,localtimestamp
                from users u,companies c where u.email='choi@test.com' and c.business_number='4567890121'
                returning company_member_id
                """)) { assertTrue(r.next()); member=r.getLong(1); }
            s.executeUpdate("insert into company_member_roles(company_member_id,role) values ("+member+",'DRIVER')");
        }
        try {
            Res created=post(API,body("경기80바9126","AVAILABLE",""+member),token);
            assertEquals(201,created.status(),created.body());
            String id=field(created.body(),"id");
            assertEquals("",field(created.body(),"driver"));
            assertEquals(0,number("select count(*) from vehicle_assignments where vehicle_id="+id));
            // Existing standing assignments must not appear as current use or be ended by edits.
            try(var c=db();var s=c.createStatement()) {
                s.executeUpdate("insert into vehicle_assignments(vehicle_id,driver_id,company_member_id,assigned_at) select "+id+",driver_id,"+member+",localtimestamp from drivers where user_id=(select user_id from company_members where company_member_id="+member+")");
            }
            assertEquals(200,put(id,body("경기80바9126","AVAILABLE","null"),token).status());
            assertEquals(1,number("select count(*) from vehicle_assignments where vehicle_id="+id+" and ended_at is null"));
            assertEquals(200,get(API,token).status());
            // 시드① 에는 이미 끝난 배차가 있어 같은 기사로 또 넣으면 ux_shipment_driver_slot 에 걸림 → 배차가 없는 모집 중 요청을 고름
            try(var c=db();var s=c.createStatement()) {
                s.executeUpdate("""
                    insert into shipment_assignments(shipment_id,driver_id,vehicle_id,carrier_company_id,
                        company_member_id,assigned_by_user_id,status,assigned_at)
                    select s.shipment_id,d.driver_id,%s,m.company_id,m.company_member_id,s.created_by_user_id,'PENDING',localtimestamp
                    from shipments s,drivers d,company_members m
                    where s.status='REQUESTED' and s.pickup_at > localtimestamp
                      and not exists (select 1 from shipment_assignments x where x.shipment_id=s.shipment_id and x.status not in ('REJECTED','CANCELLED'))
                      and d.user_id=m.user_id and m.company_member_id=%s
                    order by s.shipment_id limit 1
                    """.formatted(id,member));
            }
            try {
                assertTrue(get(API,token).body().contains("\"status\":\"BOOKED\""));
                assertEquals(409,put(id,body("경기80바9126","MAINTENANCE","null"),token).status());
                try(var c=db();var s=c.createStatement()) { s.executeUpdate("update shipment_assignments set status='ACCEPTED',accepted_at=localtimestamp where vehicle_id="+id); }
                assertTrue(get(API,token).body().contains("최직영"));
                try(var c=db();var s=c.createStatement()) { s.executeUpdate("update shipment_assignments set status='DEPARTED',accepted_at=localtimestamp,departed_at=localtimestamp where vehicle_id="+id); }
                assertTrue(get(API,token).body().contains("\"status\":\"IN_USE\""));
                try(var c=db();var s=c.createStatement()) { s.executeUpdate("update shipment_assignments set status='COMPLETED',ended_at=localtimestamp where vehicle_id="+id); }
                assertFalse(get(API,token).body().contains("최직영"));
            } finally {
                try(var c=db();var s=c.createStatement()) { s.executeUpdate("delete from shipment_assignments where vehicle_id="+id); }
            }
            Res release=put(id,body("경기80바9126","AVAILABLE","null"),token);
            assertEquals(200,release.status(),release.body());
            assertEquals("",field(release.body(),"driver"));
            assertEquals(1,number("select count(*) from vehicle_assignments where vehicle_id="+id+" and ended_at is null"));
        } finally {
            try(var c=db();var s=c.createStatement()) {
                s.executeUpdate("delete from vehicle_assignments where company_member_id="+member);
                s.executeUpdate("delete from company_member_roles where company_member_id="+member);
                s.executeUpdate("delete from company_members where company_member_id="+member);
            }
        }
    }
}
