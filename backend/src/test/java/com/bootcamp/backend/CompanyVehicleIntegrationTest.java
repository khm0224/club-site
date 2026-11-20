package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.*;
import java.sql.*;
import org.junit.jupiter.api.Test;
import com.bootcamp.backend.support.*;

class CompanyVehicleIntegrationTest extends Ver18SpringTest {
    private static final String API="/api/companies/me/vehicles";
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
        assertEquals("null",field(created.body(),"driverMemberId"));
        assertTrue(get(API,token).body().contains("경기80바9123"));
        assertEquals(409,post(API,body("경기80바9123","AVAILABLE","null"),token).status());
        Res updated=put(id,body("경기80바9123","MAINTENANCE","null"),token);
        assertEquals(200,updated.status(),updated.body());
        assertEquals("MAINTENANCE",field(updated.body(),"status"));
        assertEquals(1,number("select count(*) from vehicles where vehicle_id="+id+" and status='MAINTENANCE' and owner_type='COMPANY' and verification_status='NOT_APPROVED'"));
        assertEquals(400,post(API,body("경기80바9124","IN_USE","null"),token).status());
    }
    @Test void companyScopeAndDriverMembershipAreEnforced() throws Exception {
        String owner=login("hwaju@test.com");
        assertEquals(403,get(API,login("choi@test.com")).status());
        assertEquals(403,get(API,login("park@test.com")).status());
        long foreignVehicle=number("select vehicle_id from vehicles where plate_number='경기12바3456'");
        assertEquals(404,put(""+foreignVehicle,body("경기12바3456","AVAILABLE","null"),owner).status());
        long foreignMember=number("select m.company_member_id from company_members m join users u on u.user_id=m.user_id where u.email='choi@test.com' limit 1");
        Res rejected=post(API,body("경기80바9125","AVAILABLE",""+foreignMember),owner);
        assertEquals(400,rejected.status(),rejected.body());
        assertEquals(0,number("select count(*) from vehicles where plate_number='경기80바9125'"));
    }
    @Test void driverAssignmentAndReleaseUseRealMembershipAndKeepHistory() throws Exception {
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
            assertTrue(get(API+"/drivers",token).body().contains("최직영"));
            Res created=post(API,body("경기80바9126","AVAILABLE",""+member),token);
            assertEquals(201,created.status(),created.body());
            String id=field(created.body(),"id");
            assertEquals("최직영",field(created.body(),"driver"));
            assertEquals(1,number("select count(*) from vehicle_assignments where vehicle_id="+id+" and ended_at is null"));
            try(var c=db();var s=c.createStatement()) {
                s.executeUpdate("""
                    insert into shipment_assignments(shipment_id,driver_id,vehicle_id,carrier_company_id,
                        company_member_id,assigned_by_user_id,status,assigned_at)
                    select s.shipment_id,d.driver_id,%s,m.company_id,m.company_member_id,s.created_by_user_id,'PENDING',localtimestamp
                    from shipments s,drivers d,company_members m
                    where s.title like '[시드①]%%' and d.user_id=m.user_id and m.company_member_id=%s limit 1
                    """.formatted(id,member));
            }
            try {
                assertTrue(get(API,token).body().contains("\"status\":\"BOOKED\""));
                assertEquals(409,put(id,body("경기80바9126","MAINTENANCE","null"),token).status());
                try(var c=db();var s=c.createStatement()) { s.executeUpdate("update shipment_assignments set status='DEPARTED',accepted_at=localtimestamp,departed_at=localtimestamp where vehicle_id="+id); }
                assertTrue(get(API,token).body().contains("\"status\":\"IN_USE\""));
            } finally {
                try(var c=db();var s=c.createStatement()) { s.executeUpdate("delete from shipment_assignments where vehicle_id="+id); }
            }
            Res release=put(id,body("경기80바9126","AVAILABLE","null"),token);
            assertEquals(200,release.status(),release.body());
            assertEquals("null",field(release.body(),"driverMemberId"));
            assertEquals(1,number("select count(*) from vehicle_assignments where vehicle_id="+id+" and ended_at is not null"));
        } finally {
            try(var c=db();var s=c.createStatement()) {
                s.executeUpdate("delete from vehicle_assignments where company_member_id="+member);
                s.executeUpdate("delete from company_member_roles where company_member_id="+member);
                s.executeUpdate("delete from company_members where company_member_id="+member);
            }
        }
    }
}
