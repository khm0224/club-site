package com.bootcamp.backend.vehicle.service;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.*;
import java.util.*;
import javax.sql.DataSource;
import org.springframework.stereotype.Service;
import org.springframework.context.annotation.DependsOn;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.transaction.annotation.Transactional;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.request.entity.*;
import com.bootcamp.backend.request.repository.ShipmentRepository;
import com.bootcamp.backend.assignment.entity.*;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;
import com.bootcamp.backend.user.entity.*;
import com.bootcamp.backend.user.repository.*;
import com.bootcamp.backend.vehicle.entity.*;
import com.bootcamp.backend.vehicle.repository.VehicleRepository;

/** Physical company-vehicle custody is independent of cargo completion and freight payment. */
@Service
@DependsOn("companyVehicleReservationService")
public class CompanyVehicleLoanService {
    private final JdbcTemplate jdbc;
    private final ShipmentRepository shipments;
    private final ShipmentAssignmentRepository assignments;
    private final VehicleRepository vehicles;
    private final CompanyMemberRepository members;
    private final DriverRepository drivers;
    private final Clock clock;
    public CompanyVehicleLoanService(DataSource source,ShipmentRepository shipments,ShipmentAssignmentRepository assignments,
        VehicleRepository vehicles,CompanyMemberRepository members,DriverRepository drivers,Clock clock,
        @org.springframework.beans.factory.annotation.Value("${app.vehicle-loans.initialize-schema:true}") boolean initialize) {
        this.jdbc=new JdbcTemplate(source); this.shipments=shipments; this.assignments=assignments;
        this.vehicles=vehicles; this.members=members; this.drivers=drivers; this.clock=clock;
        if(initialize) new ResourceDatabasePopulator(new ClassPathResource("company-vehicle-loans.sql")).execute(source);
    }
    public record View(Long loanId,Long shipmentId,Long assignmentId,Long vehicleId,String status,
        String handoverAddress,String handoverDetailAddress,String returnAddress,String returnDetailAddress,
        String contactName,String contactPhone,String instructions,String originAddress,
        BigDecimal distanceKm,Long durationSeconds,Integer bufferMinutes,
        LocalDateTime plannedHandoverAt,LocalDateTime automaticReturnAt,LocalDateTime expectedReturnAt,
        LocalDateTime returnDueAt,LocalDateTime handedOverAt,LocalDateTime returnStartedAt,
        LocalDateTime returnReportedAt,LocalDateTime returnConfirmedAt,String holdReason) {}
    private View map(ResultSet r,int row) throws SQLException {
        return new View(r.getLong("loan_id"),r.getLong("shipment_id"),nullableLong(r,"shipment_assignment_id"),
            nullableLong(r,"vehicle_id"),r.getString("status"),r.getString("handover_address"),r.getString("handover_detail_address"),
            r.getString("return_address"),r.getString("return_detail_address"),r.getString("return_contact_name"),
            r.getString("return_contact_phone"),r.getString("return_instructions"),r.getString("return_from_address"),
            r.getBigDecimal("return_distance_km"),nullableLong(r,"return_duration_seconds"),nullableInteger(r,"return_buffer_minutes"),
            r.getObject("planned_handover_at",LocalDateTime.class),r.getObject("automatic_return_at",LocalDateTime.class),
            r.getObject("expected_return_at",LocalDateTime.class),r.getObject("return_due_at",LocalDateTime.class),
            r.getObject("handed_over_at",LocalDateTime.class),r.getObject("return_started_at",LocalDateTime.class),
            r.getObject("return_reported_at",LocalDateTime.class),r.getObject("return_confirmed_at",LocalDateTime.class),r.getString("return_hold_reason"));
    }
    public View find(Long shipmentId) {
        return jdbc.query("select * from company_vehicle_loans where shipment_id=? order by loan_id desc limit 1",this::map,shipmentId)
            .stream().findFirst().orElse(null);
    }
    private static Long nullableLong(ResultSet row,String column) throws SQLException {
        long value=row.getLong(column);
        return row.wasNull() ? null : value;
    }
    private static Integer nullableInteger(ResultSet row,String column) throws SQLException {
        int value=row.getInt(column);
        return row.wasNull() ? null : value;
    }
    @Transactional(readOnly=true)
    public List<View> pendingForDriver(Long userId) {
        var driver=drivers.findByUser_UserId(userId).orElseThrow(() -> BusinessException.forbidden("기사 회원만 이용할 수 있습니다."));
        return jdbc.query("""
            select l.* from company_vehicle_loans l join shipments s on s.shipment_id=l.shipment_id
            where l.driver_id=? and l.status in ('IN_USE','RETURNING','RETURN_PENDING')
                and s.status in ('DELIVERED','COMPLETED') order by l.return_due_at,l.loan_id
            """,this::map,driver.getDriverId());
    }
    public String custodyDriver(Long vehicleId) {
        return jdbc.query("""
            select u.name from company_vehicle_loans l join drivers d on d.driver_id=l.driver_id join users u on u.user_id=d.user_id
            where l.vehicle_id=? and l.status in ('IN_USE','RETURNING','RETURN_PENDING')
            """,(r,n)->r.getString(1),vehicleId).stream().findFirst().orElse(null);
    }
    @Transactional(readOnly=true)
    public View view(Long userId,Long shipmentId) {
        var shipment=shipments.findById(shipmentId).orElseThrow(() -> BusinessException.notFound("운송 요청을 찾을 수 없습니다."));
        boolean manager=manager(userId,shipment);
        var current=assignments.findFirstByShipment_ShipmentIdAndStatusNotInOrderByShipmentAssignmentIdDesc(shipmentId,ShipmentAssignment.CLOSED_WITHOUT_RUN).orElse(null);
        boolean assigned=current!=null && current.isDrivenBy(userId);
        boolean mine=jdbc.queryForObject("""
            select count(*) from company_vehicle_loans l join drivers d on d.driver_id=l.driver_id
            where l.shipment_id=? and d.user_id=? and l.status<>'CANCELLED'
            """,Long.class,shipmentId,userId)>0;
        // Drivers can inspect return obligations before applying; contact details stay private until assigned.
        boolean applicant=shipment.getStatus()==ShipmentStatus.REQUESTED && drivers.findByUser_UserId(userId).isPresent();
        if(!shipment.isOwnedBy(userId) && !manager && !mine && !assigned && !applicant)
            throw BusinessException.forbidden("차량을 제공한 회사와 해당 기사만 반납 정보를 볼 수 있습니다.");
        var view=find(shipmentId);
        if(view!=null && view.status().equals("CANCELLED") && assigned && !manager && !shipment.isOwnedBy(userId)) return null;
        if(view==null || !applicant || mine || manager || shipment.isOwnedBy(userId)) return view;
        return new View(view.loanId(),view.shipmentId(),null,view.vehicleId(),view.status(),view.handoverAddress(),view.handoverDetailAddress(),
            view.returnAddress(),view.returnDetailAddress(),null,null,view.instructions(),view.originAddress(),view.distanceKm(),view.durationSeconds(),
            view.bufferMinutes(),view.plannedHandoverAt(),view.automaticReturnAt(),view.expectedReturnAt(),view.returnDueAt(),null,null,null,null,null);
    }
    @Transactional(propagation=org.springframework.transaction.annotation.Propagation.MANDATORY)
    public void save(Shipment shipment,Vehicle vehicle,VehicleReturnPlanner.Settings settings,VehicleReturnPlanner.Preview plan) {
        jdbc.update("""
            insert into company_vehicle_loans(shipment_id,reservation_id,vehicle_id,owner_company_id,created_by_user_id,
                handover_address,handover_detail_address,handover_lat,handover_lng,
                return_address,return_detail_address,return_lat,return_lng,
                return_contact_name,return_contact_phone,return_instructions,return_from_address,return_from_lat,return_from_lng,
                return_distance_km,return_duration_seconds,return_buffer_minutes,planned_handover_at,automatic_return_at,return_due_at)
            values (?,(select reservation_id from company_vehicle_reservations where shipment_id=?),?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            """,shipment.getShipmentId(),shipment.getShipmentId(),vehicle==null ? null : vehicle.getVehicleId(),
            shipment.getSenderCompany().getCompanyId(),shipment.getCreatedByUser().getUserId(),
            plan.handoverAddress(),clean(settings.handoverDetailAddress()),plan.handoverPoint().lat(),plan.handoverPoint().lng(),
            plan.returnAddress(),clean(settings.returnDetailAddress()),plan.returnPoint().lat(),plan.returnPoint().lng(),
            clean(settings.contactName()),clean(settings.contactPhone()),clean(settings.instructions()),plan.originAddress(),
            plan.originPoint().lat(),plan.originPoint().lng(),plan.distanceKm(),plan.durationSeconds(),plan.bufferMinutes(),
            shipment.getPickupAt(),plan.minimumAt(),plan.returnDueAt());
        jdbc.update("update company_vehicle_reservations set ends_at=greatest(ends_at,?) where shipment_id=?",plan.returnDueAt(),shipment.getShipmentId());
    }
    @Transactional(propagation=org.springframework.transaction.annotation.Propagation.MANDATORY)
    public void bind(ShipmentAssignment a) {
        var s=a.getShipment(); var loan=find(s.getShipmentId());
        if(loan==null) return;
        boolean borrowed=a.getVehicle().getOwnerType()==OwnerType.COMPANY && s.getSenderCompany()!=null
            && a.getVehicle().getOwnerCompany().getCompanyId().equals(s.getSenderCompany().getCompanyId())
            && s.getVehicleProvisionType()!=VehicleProvisionType.DRIVER_PROVIDED;
        if(!borrowed) { cancelUnstarted(s.getShipmentId(),null,"기사 차량 이용으로 회사 차량 제공이 취소됐습니다."); return; }
        if(!Set.of("RESERVED","CANCELLED").contains(loan.status())) throw BusinessException.conflict("차량 대여 상태가 변경됐습니다.");
        jdbc.update("""
            update company_vehicle_loans set status='RESERVED',cancelled_at=null,cancelled_by_user_id=null,cancellation_reason=null,
                shipment_assignment_id=?,driver_id=?,vehicle_id=?,
                reservation_id=(select reservation_id from company_vehicle_reservations where shipment_id=?),updated_at=localtimestamp
            where loan_id=?
            """,a.getShipmentAssignmentId(),a.getDriver().getDriverId(),a.getVehicle().getVehicleId(),s.getShipmentId(),loan.loanId());
        jdbc.update("update company_vehicle_reservations set ends_at=greatest(ends_at,?) where shipment_id=?",loan.returnDueAt(),s.getShipmentId());
    }
    /** Departure explicitly includes confirmation that the provided vehicle was collected. */
    public void start(ShipmentAssignment assignment) {
        if(assignment.getVehicle().getOwnerType()!=OwnerType.COMPANY) return;
        Long vehicleId=assignment.getVehicle().getVehicleId();
        vehicles.findByIdForUpdate(vehicleId).orElseThrow(() -> BusinessException.notFound("회사 차량을 찾을 수 없습니다."));
        if(jdbc.queryForObject("select count(*) from company_vehicle_loans where vehicle_id=? and shipment_id<>? and status in ('IN_USE','RETURNING','RETURN_PENDING')",Long.class,vehicleId,assignment.getShipment().getShipmentId())>0)
            throw BusinessException.conflict("이전 운송의 차량 반납 확인이 필요합니다.");
        var loan=find(assignment.getShipment().getShipmentId());
        if(loan==null || !Objects.equals(loan.assignmentId(),assignment.getShipmentAssignmentId()) || !loan.status().equals("RESERVED")) return;
        jdbc.update("update company_vehicle_loans set status='IN_USE',handed_over_at=?,updated_at=localtimestamp where loan_id=? and status='RESERVED'",LocalDateTime.now(clock),loan.loanId());
    }
    public void detach(Long assignmentId) {
        jdbc.update("update company_vehicle_loans set shipment_assignment_id=null,driver_id=null,updated_at=localtimestamp where shipment_assignment_id=? and status='RESERVED'",assignmentId);
    }
    /**
     * actor = 취소한 사람. 시스템 취소(모집 마감 · 기사 차량으로 배차)는 null → 대여를 만든 사람을 남김 (사유 글로 자동 취소임을 알 수 있음).
     * 공용 DB 의 chk_vehicle_loan_cancellation 이 취소 상태에 취소한 사람을 요구해서, 비워 두면 취소 전체가 실패함
     */
    public void cancelUnstarted(Long shipmentId,Long actor,String reason) {
        jdbc.update("update company_vehicle_loans set status='CANCELLED',cancelled_at=?,cancelled_by_user_id=coalesce(cast(? as bigint),created_by_user_id),cancellation_reason=?,updated_at=localtimestamp where shipment_id=? and status='RESERVED'",
            LocalDateTime.now(clock),actor,reason,shipmentId);
    }
    public void refreshPlannedTime(Long shipmentId,LocalDateTime before,LocalDateTime after) {
        var loan=find(shipmentId);
        if(loan==null || !loan.status().equals("RESERVED") || before==null || loan.automaticReturnAt()==null) return;
        var minimum=loan.automaticReturnAt().plus(Duration.between(before,after));
        boolean auto=Objects.equals(loan.returnDueAt(),loan.automaticReturnAt());
        if(!auto && loan.returnDueAt().isBefore(minimum))
            throw BusinessException.conflict("변경한 하차 시각으로는 차량 반납 기한을 지킬 수 없습니다.");
        jdbc.update("update company_vehicle_loans set automatic_return_at=?,return_due_at=?,updated_at=localtimestamp where loan_id=?",minimum,auto ? minimum : loan.returnDueAt(),loan.loanId());
    }
    @Transactional
    public View action(Long userId,Long shipmentId,String action,String reason) {
        var before=find(shipmentId);
        if(before==null || before.assignmentId()==null) throw BusinessException.conflict("배차된 회사 차량 대여가 없습니다.");
        var a=assignments.findByIdForUpdate(before.assignmentId()).orElseThrow(() -> BusinessException.notFound("배차를 찾을 수 없습니다."));
        boolean company=action.equals("confirm") || action.equals("hold");
        if(company ? !manager(userId,a.getShipment()) : !a.isDrivenBy(userId))
            throw BusinessException.forbidden(company ? "차량 소유 회사의 관리자·배차 담당자만 확인할 수 있습니다." : "배차된 기사만 반납을 처리할 수 있습니다.");
        vehicles.findByIdForUpdate(before.vehicleId()).orElseThrow(() -> BusinessException.notFound("차량을 찾을 수 없습니다."));
        var loan=jdbc.query("select * from company_vehicle_loans where loan_id=? for update",this::map,before.loanId()).getFirst();
        var now=LocalDateTime.now(clock);
        if(action.equals("start")) {
            require(loan,"IN_USE");
            if(!Set.of(AssignmentStatus.DELIVERED,AssignmentStatus.COMPLETED).contains(a.getStatus()))
                throw BusinessException.conflict("모든 운송 작업을 완료한 뒤 차량 복귀를 시작해 주세요.");
            jdbc.update("update company_vehicle_loans set status='RETURNING',return_started_at=?,updated_at=localtimestamp where loan_id=?",now,loan.loanId());
        } else if(action.equals("report")) {
            require(loan,"RETURNING");
            jdbc.update("update company_vehicle_loans set status='RETURN_PENDING',return_reported_at=?,return_reported_by_user_id=?,return_hold_reason=null,updated_at=localtimestamp where loan_id=?",now,userId,loan.loanId());
        } else if(action.equals("confirm")) {
            require(loan,"RETURN_PENDING");
            jdbc.update("update company_vehicle_loans set status='RETURNED',returned_at=return_reported_at,return_confirmed_at=?,return_confirmed_by_user_id=?,return_hold_reason=null,updated_at=localtimestamp where loan_id=?",now,userId,loan.loanId());
        } else if(action.equals("hold")) {
            require(loan,"RETURN_PENDING");
            if(clean(reason)==null || reason.length()>500) throw BusinessException.badRequest("반납 확인 보류 사유를 500자 이내로 입력해 주세요.");
            // 보류 = 보고를 없던 것으로 하고 복귀 중으로 (기사가 다시 보고). 공용 DB 의 chk_vehicle_loan_progress 가 복귀 중에는 보고 시각 · 보고자가 비어 있기를 요구함
            jdbc.update("update company_vehicle_loans set status='RETURNING',return_hold_reason=?,return_reported_at=null,return_reported_by_user_id=null,updated_at=localtimestamp where loan_id=?",reason.trim(),loan.loanId());
        } else throw BusinessException.badRequest("지원하지 않는 차량 반납 처리입니다.");
        return find(shipmentId);
    }
    private boolean manager(Long userId,Shipment shipment) {
        if(shipment.getSenderCompany()==null) return false;
        return members.findByUser_UserIdAndStatus(userId,MemberStatus.ACTIVE).stream().anyMatch(m ->
            m.getCompany().getCompanyId().equals(shipment.getSenderCompany().getCompanyId())
                && (m.hasRole(CompanyRole.ADMIN) || m.hasRole(CompanyRole.DISPATCHER)));
    }
    private static void require(View loan,String status) {
        if(!loan.status().equals(status)) throw BusinessException.conflict("차량 대여 상태가 변경됐습니다. 현재 상태: "+loan.status());
    }
    private static String clean(String value) { return value==null || value.isBlank() ? null : value.trim(); }
}
