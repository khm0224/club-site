package com.bootcamp.backend.vehicle.service;

import java.time.*;
import java.util.*;
import javax.sql.DataSource;
import org.springframework.stereotype.Service;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.transaction.annotation.Transactional;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.request.dto.ShipmentCreateRequest;
import com.bootcamp.backend.request.entity.*;
import com.bootcamp.backend.user.entity.Company;
import com.bootcamp.backend.vehicle.entity.*;
import com.bootcamp.backend.vehicle.repository.VehicleRepository;
import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.assignment.entity.VehicleUsageType;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;

/** Writers serialize on the vehicle row. Released reservations remain available as request history. */
@Service
public class CompanyVehicleReservationService {
    // Requested shipments stop occupying a vehicle exactly at pickup time; assigned work keeps its reservation.
    private static final String ACTIVE_RESERVATION = """
        (not exists (select 1 from company_vehicle_loans released where released.shipment_id=s.shipment_id
            and released.status in ('RETURNED','CANCELLED'))
        and ((s.status not in ('CANCELLED','COMPLETED') and (s.status <> 'REQUESTED' or s.pickup_at > ?))
            or exists (select 1 from company_vehicle_loans used where used.shipment_id=s.shipment_id
                and used.status in ('IN_USE','RETURNING','RETURN_PENDING'))))
        """;
    private final JdbcTemplate jdbc;
    private final VehicleRepository vehicles;
    private final ShipmentAssignmentRepository jobs;
    private final Clock clock;
    public CompanyVehicleReservationService(DataSource dataSource, VehicleRepository vehicles, ShipmentAssignmentRepository jobs, Clock clock,
        @org.springframework.beans.factory.annotation.Value("${app.vehicle-reservations.initialize-schema:true}") boolean initializeSchema) {
        this.jdbc=new JdbcTemplate(dataSource); this.vehicles=vehicles; this.jobs=jobs; this.clock=clock;
        // Additive, idempotent schema migration; no existing rows or columns are changed.
        if(initializeSchema) new ResourceDatabasePopulator(new ClassPathResource("company-vehicle-reservations.sql")).execute(dataSource);
    }
    public record Selection(int vehicleNumber, Long vehicleId, VehicleProvisionType vehicleProvisionType,
            Boolean deferVehicleSelection, @jakarta.validation.Valid VehicleReturnPlanner.Settings returnSettings) {
        public Selection(int vehicleNumber,Long vehicleId) { this(vehicleNumber,vehicleId,null,false,null); }
        public Selection(int vehicleNumber,Long vehicleId,VehicleProvisionType policy) { this(vehicleNumber,vehicleId,policy,false,null); }
        public Selection(int vehicleNumber,Long vehicleId,VehicleProvisionType policy,Boolean deferred) { this(vehicleNumber,vehicleId,policy,deferred,null); }
        public VehicleProvisionType policy() { return vehicleProvisionType==null ? VehicleProvisionType.COMPANY_PROVIDED : vehicleProvisionType; }
        public boolean deferred() { return Boolean.TRUE.equals(deferVehicleSelection); }
    }
    public record Reserved(Long vehicleId,String plate,VehicleType type,java.math.BigDecimal tonnage,boolean active) {}
    @Transactional(propagation=org.springframework.transaction.annotation.Propagation.MANDATORY)
    public Map<Integer,Vehicle> validateAndLock(ShipmentCreateRequest req,Company company) {
        return validateAndLock(req,company,req.getDeliveryAt());
    }
    @Transactional(propagation=org.springframework.transaction.annotation.Propagation.MANDATORY)
    public Map<Integer,Vehicle> validateAndLock(ShipmentCreateRequest req,Company company,LocalDateTime delivery) {
        return validateAndLock(req,company,delivery,Map.of());
    }
    @Transactional(propagation=org.springframework.transaction.annotation.Propagation.MANDATORY)
    public Map<Integer,Vehicle> validateAndLock(ShipmentCreateRequest req,Company company,LocalDateTime delivery,
            Map<Integer,VehicleReturnPlanner.Preview> returns) {
        VehicleRequirements.validate(req.getCargoTemperature(),req.getRequiredVehicleType());
        var selections=req.getProvidedVehicles();
        if (selections==null || selections.isEmpty()) {
            if (req.getProvidedVehicleCount()!=null && req.getProvidedVehicleCount()>0)
                throw BusinessException.badRequest("제공할 운송 계획과 실제 회사 차량을 선택해 주세요.");
            return Map.of(); // older API clients retain their provision-type declaration, without a reservation
        }
        if (company==null || !company.isApproved()) throw BusinessException.forbidden("인증된 회사의 차량만 제공할 수 있습니다.");
        if (!Objects.equals(req.getProvidedVehicleCount(),selections.size())) throw BusinessException.badRequest("제공 차량 수와 선택 내용을 확인해 주세요.");
        var result=new HashMap<Integer,Vehicle>(); var ids=new HashSet<Long>();
        for(var selection:selections) {
            if(selection!=null && ((selection.vehicleId()==null) != selection.deferred()))
                throw BusinessException.badRequest("회사 차량을 선택하거나 나중에 지정을 명시해 주세요.");
            if(selection==null || selection.policy()==VehicleProvisionType.DRIVER_PROVIDED || selection.vehicleNumber()<1 || selection.vehicleNumber()>req.getVehicleCount()
                || (selection.vehicleId()!=null && !ids.add(selection.vehicleId())) || result.containsKey(selection.vehicleNumber()))
                throw BusinessException.badRequest("운송 계획과 차량은 중복 없이 선택해 주세요.");
            result.put(selection.vehicleNumber(),null);
        }
        var window=window(req);
        if(delivery!=null && delivery.isAfter(window[1])) window[1]=delivery;
        for(var plan:returns.values()) if(plan.returnDueAt().isAfter(window[1])) window[1]=plan.returnDueAt();
        for(var selection:selections.stream().filter(s -> s.vehicleId()!=null).sorted(Comparator.comparing(Selection::vehicleId)).toList()) {
            var vehicle=vehicles.findByIdForUpdate(selection.vehicleId())
                .filter(v -> v.getOwnerType()==OwnerType.COMPANY && v.getOwnerCompany().getCompanyId().equals(company.getCompanyId()))
                .orElseThrow(() -> BusinessException.badRequest("우리 회사 차량을 선택해 주세요."));
            if(!vehicle.isApproved() || !vehicle.canCarry(req.getRequiredVehicleType(),req.getRequiredTonnage(),req.isRequiresLift(),req.getCargoTemperature()))
                throw BusinessException.badRequest("선택 차량의 승인·운행 상태·온도·차종·적재 한도를 확인해 주세요.");
            if(conflicts(vehicle.getVehicleId(),window[0],window[1],-1L)
                || !jobs.findVehicleIdsBookedBetween(List.of(vehicle.getVehicleId()),ShipmentAssignment.IN_PROGRESS,-1L,window[0],window[1]).isEmpty())
                throw BusinessException.conflict("선택 차량의 예약 일정이 겹칩니다. 다른 차량을 선택해 주세요.");
            result.put(selection.vehicleNumber(),vehicle);
        }
        long pending=selections.stream().filter(s -> s.vehicleId()==null).count();
        if(pending>0) {
            long available=vehicles.findByOwnerCompany_CompanyIdOrderByVehicleIdDesc(company.getCompanyId()).stream()
                .filter(v -> !ids.contains(v.getVehicleId()) && v.isApproved() && v.canCarry(req.getRequiredVehicleType(),req.getRequiredTonnage(),req.isRequiresLift(),req.getCargoTemperature()))
                .filter(v -> !conflicts(v.getVehicleId(),window[0],window[1],-1L))
                .filter(v -> jobs.findVehicleIdsBookedBetween(List.of(v.getVehicleId()),ShipmentAssignment.IN_PROGRESS,-1L,window[0],window[1]).isEmpty()).count();
            if(available<pending) throw BusinessException.badRequest("조건과 일정에 맞는 회사 차량이 부족합니다.");
        }
        return result;
    }
    public LocalDateTime[] window(ShipmentCreateRequest req) {
        var start=req.getPickupAt().minusHours(3);
        var end=req.getPickupAt().plusHours(3);
        if(req.getDeliveryAt()!=null && req.getDeliveryAt().isAfter(end)) end=req.getDeliveryAt();
        if(req.getDeliveryDueAt()!=null && req.getDeliveryDueAt().isAfter(end)) end=req.getDeliveryDueAt();
        // In round-trip requests deliveryDueAt is the return deadline; otherwise use a conservative fallback.
        if(req.getTripType()==TripType.ROUND_TRIP && req.getDeliveryDueAt()==null) end=end.plusDays(1);
        return new LocalDateTime[]{start,end};
    }
    public void reserve(Shipment shipment,Vehicle vehicle,ShipmentCreateRequest req) {
        var w=window(shipment);
        jdbc.update("insert into company_vehicle_reservations(shipment_id,vehicle_id,starts_at,ends_at) values (?,?,?,?)",
            shipment.getShipmentId(),vehicle.getVehicleId(),w[0],w[1]);
    }
    public boolean conflicts(Long vehicleId,LocalDateTime start,LocalDateTime end,Long exclude) {
        // Actual custody blocks a new departure even when the freight request is already COMPLETED or overdue.
        if(jdbc.queryForObject("select count(*) from company_vehicle_loans where vehicle_id=? and shipment_id<>? and status in ('IN_USE','RETURNING','RETURN_PENDING')",
            Long.class,vehicleId,exclude)>0) return true;
        return jdbc.queryForObject("""
            select count(*) from company_vehicle_reservations r join shipments s on s.shipment_id=r.shipment_id
            where r.vehicle_id=? and r.shipment_id<>? and %s
            and r.starts_at < ? and r.ends_at > ?
            """.formatted(ACTIVE_RESERVATION),Long.class,vehicleId,exclude,LocalDateTime.now(clock),end,start)>0;
    }
    public void refreshWindow(Shipment shipment) {
        var reserved=forShipment(shipment.getShipmentId());
        if(reserved.isEmpty()) return;
        var id=reserved.get().vehicleId();
        vehicles.findByIdForUpdate(id).orElseThrow(() -> BusinessException.notFound("차량을 찾을 수 없습니다."));
        var w=window(shipment);
        if(conflicts(id,w[0],w[1],shipment.getShipmentId())
            || !jobs.findVehicleIdsBookedBetween(List.of(id),ShipmentAssignment.IN_PROGRESS,shipment.getShipmentId(),w[0],w[1]).isEmpty())
            throw BusinessException.conflict("변경한 예상 시간에 다른 차량 일정이 겹칩니다.");
        jdbc.update("update company_vehicle_reservations set starts_at=?,ends_at=? where shipment_id=?",w[0],w[1],shipment.getShipmentId());
    }
    public Optional<Reserved> forShipment(Long shipmentId) {
        return Optional.ofNullable(forShipments(List.of(shipmentId)).get(shipmentId));
    }
    /** Fetch the visible page in one query, including each request's exact reserved vehicle. */
    public Map<Long,Reserved> forShipments(Collection<Long> shipmentIds) {
        if(shipmentIds.isEmpty()) return Map.of();
        var params=new ArrayList<Object>();
        params.add(LocalDateTime.now(clock));
        params.addAll(shipmentIds);
        return jdbc.query("""
            select r.shipment_id,v.vehicle_id,v.plate_number,v.vehicle_type,v.tonnage,(%s) as active
            from company_vehicle_reservations r join shipments s on s.shipment_id=r.shipment_id
            join vehicles v on v.vehicle_id=r.vehicle_id where r.shipment_id in (%s)
            """.formatted(ACTIVE_RESERVATION,String.join(",",Collections.nCopies(shipmentIds.size(),"?"))),
            r -> {
                var result=new HashMap<Long,Reserved>();
                while(r.next()) result.put(r.getLong(1),new Reserved(r.getLong(2),r.getString(3),
                    VehicleType.valueOf(r.getString(4)),r.getBigDecimal(5),r.getBoolean(6)));
                return result;
            },params.toArray());
    }
    public boolean hasOpenReservation(Long vehicleId) {
        if(jdbc.queryForObject("select count(*) from company_vehicle_loans where vehicle_id=? and status in ('IN_USE','RETURNING','RETURN_PENDING')",Long.class,vehicleId)>0) return true;
        return jdbc.queryForObject("select count(*) from company_vehicle_reservations r join shipments s on s.shipment_id=r.shipment_id where r.vehicle_id=? and "
            +ACTIVE_RESERVATION,Long.class,vehicleId,LocalDateTime.now(clock))>0;
    }
    public LocalDateTime[] window(Shipment shipment) {
        var start=shipment.getPickupAt().minusHours(3);
        var end=shipment.getPickupAt().plusHours(3);
        if(shipment.getDeliveryAt()!=null && shipment.getDeliveryAt().isAfter(end)) end=shipment.getDeliveryAt();
        if(shipment.getDeliveryDueAt()!=null && shipment.getDeliveryDueAt().isAfter(end)) end=shipment.getDeliveryDueAt();
        if(shipment.getTripType()==TripType.ROUND_TRIP && shipment.getDeliveryDueAt()==null) end=end.plusDays(1);
        var due=jdbc.query("select return_due_at from company_vehicle_loans where shipment_id=? and status not in ('RETURNED','CANCELLED')",(r,n)->r.getObject(1,LocalDateTime.class),shipment.getShipmentId());
        for(var at:due) if(at!=null && at.isAfter(end)) end=at;
        return new LocalDateTime[]{start,end};
    }
    public boolean isReservedElsewhere(Shipment shipment,Long vehicleId) {
        var w=window(shipment);
        return conflicts(vehicleId,w[0],w[1],shipment.getShipmentId());
    }
    public void assertCanUse(Shipment shipment,Vehicle vehicle) {
        var selected=forShipment(shipment.getShipmentId());
        if(shipment.getVehicleProvisionType()!=VehicleProvisionType.OPTIONAL && selected.isPresent() && !selected.get().vehicleId().equals(vehicle.getVehicleId()))
            throw BusinessException.conflict("이 운송에 예약한 회사 차량을 사용해야 합니다.");
        if(isReservedElsewhere(shipment,vehicle.getVehicleId()))
            throw BusinessException.conflict("다른 운송에서 예약한 차량입니다.");
    }

    /** Called with the shipment and chosen vehicle locked, inside assignment creation. */
    public void finalizeVehicle(Shipment shipment,Vehicle vehicle,VehicleUsageType usage) {
        boolean companyVehicle=vehicle.getOwnerType()==OwnerType.COMPANY && shipment.getSenderCompany()!=null
            && vehicle.getOwnerCompany().getCompanyId().equals(shipment.getSenderCompany().getCompanyId());
        boolean companyUsage=usage==VehicleUsageType.COMPANY_PROVIDED
            || (usage==null && companyVehicle && shipment.getVehicleProvisionType()!=null
                && shipment.getVehicleProvisionType()!=VehicleProvisionType.DRIVER_PROVIDED);
        if((companyUsage && !companyVehicle) || (shipment.getVehicleProvisionType()==VehicleProvisionType.COMPANY_PROVIDED && !companyUsage))
            throw BusinessException.badRequest("화주가 지정한 회사 차량을 선택해 주세요.");
        assertCanUse(shipment,vehicle);
        var reservation=forShipment(shipment.getShipmentId());
        if(companyUsage && shipment.getVehicleProvisionType()!=null) {
            if(reservation.isPresent() && !reservation.get().vehicleId().equals(vehicle.getVehicleId()))
                throw BusinessException.conflict("이 운송에 예약한 회사 차량을 사용해야 합니다.");
            if(reservation.isEmpty()) {
                var w=window(shipment);
                jdbc.update("insert into company_vehicle_reservations(shipment_id,vehicle_id,starts_at,ends_at) values (?,?,?,?)",shipment.getShipmentId(),vehicle.getVehicleId(),w[0],w[1]);
            }
        } else if(shipment.getVehicleProvisionType()==VehicleProvisionType.OPTIONAL) {
            jdbc.update("delete from company_vehicle_reservations where shipment_id=?",shipment.getShipmentId());
        }
    }
}
