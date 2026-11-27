package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.*;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.service.AssignmentCreator;
import com.bootcamp.backend.assignment.service.AssignmentDecisionService;
import com.bootcamp.backend.assignment.service.AssignmentExpiryService;
import com.bootcamp.backend.request.dto.ShipmentSummary;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.repository.ShipmentRepository;
import com.bootcamp.backend.request.service.RequestDeadlineService;
import com.bootcamp.backend.request.service.RequestDeadlineTransition;
import com.bootcamp.backend.support.TestAssignments;
import com.bootcamp.backend.support.Ver18SpringTest;
import com.bootcamp.backend.vehicle.service.CompanyVehicleReservationService;

import jakarta.persistence.EntityManager;

/** Real PostgreSQL state transitions, exact time boundaries, priority and history. */
@Transactional
class RequestDeadlineIntegrationTest extends Ver18SpringTest {
    private static final LocalDateTime NOW = LocalDateTime.of(2099, 1, 1, 14, 45);
    @Autowired JdbcTemplate jdbc;
    @Autowired EntityManager em;
    @Autowired ShipmentRepository shipments;
    @Autowired RequestDeadlineService deadlines;
    @Autowired RequestDeadlineTransition transition;
    @Autowired AssignmentExpiryService expiry;
    @Autowired AssignmentCreator creator;
    @Autowired AssignmentDecisionService decisions;
    @Autowired CompanyVehicleReservationService reservations;

    long shipment(LocalDateTime pickup) {
        String columns=String.join(",",jdbc.queryForList("select column_name from information_schema.columns where table_name='shipments' and column_name<>'shipment_id' order by ordinal_position",String.class));
        long id=jdbc.queryForObject("insert into shipments ("+columns+") select "+columns+" from shipments where title like '[시드①]%' returning shipment_id",Long.class);
        jdbc.update("update shipments set title=?,status='REQUESTED',pickup_at=?,requested_at=?,delivery_at=null,delivery_due_at=null,group_id=null,is_urgent=false,vehicle_provision_type=null where shipment_id=?",
            "deadline test "+id,pickup,pickup.minusDays(1),id);
        return id;
    }
    void clear() { em.flush(); em.clear(); }
    String status(long id) { return jdbc.queryForObject("select status from shipments where shipment_id=?",String.class,id); }
    long owner() { return jdbc.queryForObject("select user_id from users where email='hwaju@test.com'",Long.class); }
    long driver() { return jdbc.queryForObject("select driver_id from drivers join users using(user_id) where email='choi@test.com'",Long.class); }
    long vehicle() { return jdbc.queryForObject("select min(vehicle_id) from vehicles",Long.class); }
    long assignment(long id,AssignmentStatus state) {
        return TestAssignments.create(em,creator,id,driver(),vehicle(),null,owner(),state);
    }
    ShipmentSummary summary(long id,LocalDateTime now) { return ShipmentSummary.from(em.find(Shipment.class,id),now); }

    @Test void urgentBoundaryIsTwelveHoursAndNeverChangesTheFareOrSurcharge() {
        long id=shipment(NOW.plusHours(12));
        assertFalse(summary(id,NOW.minusNanos(1)).urgent());
        var original=summary(id,NOW.minusSeconds(1));
        var atBoundary=summary(id,NOW);
        assertTrue(atBoundary.urgent());
        assertFalse(atBoundary.urgentSurcharge());
        assertEquals(original.estimatedFare(),atBoundary.estimatedFare());
        assertTrue(summary(id,NOW.plusHours(12).minusNanos(1)).urgent());
        assertFalse(summary(id,NOW.plusHours(12)).urgent());
    }
    @Test void registeredAt1445For1755IsImmediatelyUrgent() {
        long id=shipment(NOW.withHour(17).withMinute(55));
        assertTrue(summary(id,NOW).urgent());
        assertFalse(summary(id,NOW).urgentSurcharge());
    }
    @Test void automaticallyUrgentRequestsSortBeforeNormalRequestsAndPaginationCountsAgree() {
        long automatic=shipment(NOW.plusHours(3)),normal=shipment(NOW.plusDays(1)),paid=shipment(NOW.plusDays(2));
        jdbc.update("update shipments set estimated_fare=900000 where shipment_id=?",normal);
        jdbc.update("update shipments set estimated_fare=50000 where shipment_id=?",automatic);
        jdbc.update("update shipments set is_urgent=true where shipment_id=?",paid);
        clear();
        var page=shipments.findOpenRepresentatives(NOW,null,NOW.plusHours(12),NOW.minusHours(24),false,false,false,720,PageRequest.of(0,50,Sort.by("estimatedFare").descending()));
        var ids=page.stream().map(Shipment::getShipmentId).toList();
        assertTrue(ids.indexOf(automatic)<ids.indexOf(normal));
        assertTrue(ids.indexOf(paid)<ids.indexOf(normal));
        assertEquals(page.getTotalElements(),shipments.findOpenRepresentatives(NOW,null,NOW.plusHours(12),NOW.minusHours(24),false,false,false,720,PageRequest.of(0,1)).getTotalElements());
    }
    @Test void pickupDeadlineCancelsRequestReleasesReservationAndKeepsOriginalHistory() {
        long id=shipment(NOW);
        long vehicle=vehicle();
        jdbc.update("insert into company_vehicle_reservations(shipment_id,vehicle_id,starts_at,ends_at) values(?,?,?,?)",id,vehicle,NOW.minusHours(3),NOW.plusHours(3));
        var before=summary(id,NOW.minusMinutes(1));
        assertFalse(transition.cancelIfDue(id,NOW.minusNanos(1)));
        assertTrue(transition.cancelIfDue(id,NOW));
        clear();
        assertEquals("CANCELLED",status(id));
        var after=summary(id,NOW);
        assertEquals(before.pickupAddress(),after.pickupAddress());
        assertEquals(before.estimatedFare(),after.estimatedFare());
        assertEquals(before.pickupAt(),after.pickupAt());
        assertEquals(vehicle,reservations.forShipment(id).orElseThrow().vehicleId());
        assertFalse(reservations.forShipment(id).orElseThrow().active());
        assertEquals(1,jdbc.queryForObject("select count(*) from shipment_status_histories where shipment_id=? and to_status='CANCELLED' and changed_by_user_id is null",Integer.class,id));
        assertFalse(transition.cancelIfDue(id,NOW.plusHours(1)));
        clear();
        assertEquals(1,jdbc.queryForObject("select count(*) from notifications where shipment_id=?",Integer.class,id));
    }
    @Test void pendingApplicationsAndPreferredOffersEndWithTheRequest() {
        long id=shipment(NOW);
        jdbc.update("insert into shipment_applications(shipment_id,driver_id,status,applied_at) values(?,?,'PENDING',?)",id,driver(),NOW.minusHours(1));
        jdbc.update("insert into recurring_shipment_offers(shipment_id,driver_id,status,offered_at,expires_at) values(?,?,'PENDING',?,?)",id,driver(),NOW.minusHours(1),NOW.plusHours(1));
        assertTrue(transition.cancelIfDue(id,NOW));
        clear();
        assertEquals("REJECTED",jdbc.queryForObject("select status from shipment_applications where shipment_id=?",String.class,id));
        assertEquals(RequestDeadlineTransition.REASON,jdbc.queryForObject("select rejection_reason from shipment_applications where shipment_id=?",String.class,id));
        assertEquals("CANCELLED",jdbc.queryForObject("select status from recurring_shipment_offers where shipment_id=?",String.class,id));
    }
    @Test void pendingAssignmentAtPickupIsCancelledWithoutReopeningRecruitment() {
        var pickup=LocalDateTime.now(java.time.ZoneId.of("Asia/Seoul")).truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        long id=shipment(pickup),assignment=assignment(id,AssignmentStatus.PENDING);
        jdbc.update("update shipment_assignments set assigned_at=? where shipment_assignment_id=?",pickup.minusMinutes(10),assignment);
        clear();
        assertEquals(0,expiry.expireDue(pickup.minusNanos(1)).failed());
        assertEquals("ASSIGNED",status(id));
        assertEquals(0,expiry.expireDue(pickup).failed());
        clear();
        assertEquals("CANCELLED",status(id));
        assertEquals("CANCELLED",jdbc.queryForObject("select status from shipment_assignments where shipment_assignment_id=?",String.class,assignment));
    }
    @Test void acceptedDepartedAndRunningAssignmentsSurvivePickupAndOnlyUnassignedGroupMembersExpire() {
        UUID group=UUID.randomUUID();
        long waiting=shipment(NOW),accepted=shipment(NOW),departed=shipment(NOW),running=shipment(NOW);
        for(long id:List.of(waiting,accepted,departed,running)) jdbc.update("update shipments set group_id=? where shipment_id=?",group,id);
        assignment(accepted,AssignmentStatus.ACCEPTED);
        long departedAssignment=assignment(departed,AssignmentStatus.ACCEPTED);
        long runningAssignment=assignment(running,AssignmentStatus.ACCEPTED);
        jdbc.update("update shipment_assignments set status='DEPARTED',departed_at=? where shipment_assignment_id=?",NOW,departedAssignment);
        jdbc.update("update shipment_assignments set status='PICKED_UP',departed_at=?,picked_up_at=? where shipment_assignment_id=?",NOW,NOW,runningAssignment);
        jdbc.update("update shipments set status='PICKED_UP' where shipment_id=?",running);
        clear();
        assertEquals(0,deadlines.cancelDue(NOW).failed());
        clear();
        assertEquals("CANCELLED",status(waiting));
        assertEquals("ASSIGNED",status(accepted));
        assertEquals("ASSIGNED",status(departed));
        assertEquals("PICKED_UP",status(running));
    }
    @Test void cancellingAnAcceptedAssignmentAfterPickupAlsoEndsTheNowUnassignedRequest() {
        var past=LocalDateTime.now(java.time.ZoneId.of("Asia/Seoul")).minusMinutes(1);
        long id=shipment(past),assignment=assignment(id,AssignmentStatus.ACCEPTED);
        clear();
        decisions.cancelByCompany(owner(),id,assignment,"다른 기사 재모집 불가");
        clear();
        assertEquals("CANCELLED",status(id));
    }
}
