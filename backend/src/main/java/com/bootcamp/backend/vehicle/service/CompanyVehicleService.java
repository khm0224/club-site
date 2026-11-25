package com.bootcamp.backend.vehicle.service;

import java.math.BigDecimal;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import lombok.RequiredArgsConstructor;
import jakarta.validation.constraints.*;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.verification.verifier.Formats;
import com.bootcamp.backend.user.entity.*;
import com.bootcamp.backend.user.repository.*;
import com.bootcamp.backend.vehicle.entity.*;
import com.bootcamp.backend.vehicle.repository.*;
import com.bootcamp.backend.assignment.entity.*;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;

@Service
@Transactional
@RequiredArgsConstructor
@lombok.extern.slf4j.Slf4j
public class CompanyVehicleService {
    private final VehicleRepository vehicles;
    private final CompanyMemberRepository members;
    private final ShipmentAssignmentRepository jobs;
    private final CompanyVehicleReservationService reservations;
    private final CompanyVehiclePhotoStore photos;
    private final CompanyVehicleScheduleStore schedules;
    private final CompanyVehicleLoanService loans;
    private final com.bootcamp.backend.request.service.RegistrationTransactions scheduleTransactions;
    private final com.bootcamp.backend.request.service.LegacyDeliveryEstimateService legacyEstimates;

    @Transactional(propagation=org.springframework.transaction.annotation.Propagation.NOT_SUPPORTED)
    public List<CompanyVehicleScheduleStore.Entry> schedule(Long userId, Long id, java.time.LocalDate from, java.time.LocalDate to) {
        var rows=scheduleTransactions.read(() -> readSchedule(userId,id,from,to));
        boolean refreshed=false;
        for(var row:rows) {
            if(row.deliveryAt()!=null || row.deliveredAt()!=null
                || !Set.of("REQUESTED","ASSIGNED","PICKED_UP").contains(row.shipmentStatus())
                || Set.of("CANCELLED","REJECTED").contains(Objects.toString(row.assignmentStatus(),""))) continue;
            try { legacyEstimates.cache(row.shipmentId()); refreshed=true; }
            catch(BusinessException ex) { log.warn("Delivery estimate unavailable for shipment {}: {}",row.shipmentId(),ex.getMessage()); }
        }
        return refreshed ? scheduleTransactions.read(() -> readSchedule(userId,id,from,to)) : rows;
    }
    private List<CompanyVehicleScheduleStore.Entry> readSchedule(Long userId,Long id,java.time.LocalDate from,java.time.LocalDate to) {
        var company=admin(userId).getCompany();
        vehicles.findById(id)
            .filter(v -> v.getOwnerType()==OwnerType.COMPANY && v.getOwnerCompany().getCompanyId().equals(company.getCompanyId()))
            .orElseThrow(() -> BusinessException.notFound("회사 차량을 찾을 수 없습니다."));
        if(from==null || to==null || !to.isAfter(from) || java.time.temporal.ChronoUnit.DAYS.between(from,to)>62)
            throw BusinessException.badRequest("조회 기간은 1일 이상 62일 이내로 지정해 주세요.");
        return schedules.find(id,userId,from.atStartOfDay(),to.atStartOfDay());
    }

    @Transactional(readOnly=true)
    public List<Response> available(Long userId,com.bootcamp.backend.request.dto.ShipmentCreateRequest req) {
        if(req.getPickupAt()==null) throw BusinessException.badRequest("상차 일정을 먼저 입력해 주세요.");
        VehicleRequirements.validate(req.getCargoTemperature(),req.getRequiredVehicleType());
        var company=admin(userId).getCompany(); var w=reservations.window(req);
        return vehicles.findByOwnerCompany_CompanyIdOrderByVehicleIdDesc(company.getCompanyId()).stream()
            .filter(v -> v.isApproved() && v.canCarry(req.getRequiredVehicleType(),req.getRequiredTonnage(),req.isRequiresLift(),req.getCargoTemperature()))
            .filter(v -> !reservations.conflicts(v.getVehicleId(),w[0],w[1],-1L))
            .filter(v -> jobs.findVehicleIdsBookedBetween(List.of(v.getVehicleId()),ShipmentAssignment.IN_PROGRESS,-1L,w[0],w[1]).isEmpty())
            .map(this::response).toList();
    }

    public record Request(@NotBlank @Size(max=20) String plate,
        @NotNull VehicleType type, @NotNull @DecimalMin("0.01") @DecimalMax("99.99") @Digits(integer=2,fraction=2) BigDecimal tonnage,
        @NotNull VehicleStatus status, @Size(max=7000000) String photoData) {}
    public record Response(Long id, String plate, VehicleType type, BigDecimal tonnage, String status,
        String driver, boolean busy, String verificationStatus, String imageUrl) {}

    @Transactional(readOnly=true)
    public List<Response> list(Long userId) {
        var company = admin(userId).getCompany();
        return vehicles.findByOwnerCompany_CompanyIdOrderByVehicleIdDesc(company.getCompanyId()).stream()
            .map(this::response).toList();
    }
    // REPORT 23: 사진 디코딩은 DB 트랜잭션 밖에서 (기사 사진과 같음). 권한은 디코딩 전에 짧은 읽기로 먼저 확인하고, 쓰기 트랜잭션에서 다시 확인
    @Transactional(propagation=org.springframework.transaction.annotation.Propagation.NOT_SUPPORTED)
    public Response create(Long userId, Request request) {
        scheduleTransactions.read(() -> admin(userId));
        var photo = photos.prepare(request.photoData());
        return scheduleTransactions.write(() -> create(userId, request, photo));
    }
    private Response create(Long userId, Request request, CompanyVehiclePhotoStore.Change photo) {
        var company = admin(userId).getCompany();
        String plate = plate(request.plate());
        if (vehicles.existsByPlateNumber(plate)) throw BusinessException.conflict("이미 등록된 차량 번호입니다.");
        var vehicle = Vehicle.ofCompany(company,plate,request.type(),request.tonnage());
        vehicle.changeStatus(request.status());
        // Manual entry is not proof of ownership. Keep NOT_APPROVED until the existing verification flow passes.
        vehicles.saveAndFlush(vehicle);
        photos.store(vehicle.getVehicleId(),photo);
        return response(vehicle);
    }
    @Transactional(propagation=org.springframework.transaction.annotation.Propagation.NOT_SUPPORTED)
    public Response update(Long userId, Long id, Request request) {
        scheduleTransactions.read(() -> admin(userId));
        var photo = photos.prepare(request.photoData());
        return scheduleTransactions.write(() -> update(userId, id, request, photo));
    }
    private Response update(Long userId, Long id, Request request, CompanyVehiclePhotoStore.Change photo) {
        var company = admin(userId).getCompany();
        var vehicle = vehicles.findByIdForUpdate(id)
            .filter(v -> v.getOwnerType()==OwnerType.COMPANY && v.getOwnerCompany().getCompanyId().equals(company.getCompanyId()))
            .orElseThrow(() -> BusinessException.notFound("회사 차량을 찾을 수 없습니다."));
        if (jobs.existsByVehicle_VehicleIdAndStatusIn(id,ShipmentAssignment.IN_PROGRESS) || reservations.hasOpenReservation(id))
            throw BusinessException.conflict("배차 진행 중인 차량은 정보를 변경할 수 없습니다.");
        if (!vehicle.getPlateNumber().equals(plate(request.plate())))
            throw BusinessException.badRequest("등록된 차번은 변경할 수 없습니다. 다른 차량은 새로 등록해 주세요.");
        if (vehicle.isApproved() && (vehicle.getVehicleType().bodyType()!=request.type().bodyType() || vehicle.getTonnage().compareTo(request.tonnage())!=0))
            throw BusinessException.badRequest("승인된 차량의 차종·톤수는 변경할 수 없습니다.");
        // 같은 차체에서 온도 기능을 수정하면 실제 장비 확인을 위해 기존 승인을 해제한다.
        if (vehicle.isApproved() && vehicle.getVehicleType()!=request.type()) vehicle.requireReapproval();
        vehicle.changeSpec(request.type(),request.tonnage());
        vehicle.changeStatus(request.status());
        photos.store(vehicle.getVehicleId(),photo);
        return response(vehicle);
    }
    // Temporary company self-approval until platform document review is connected.
    public Response approve(Long userId, Long id) {
        var member=admin(userId);
        var vehicle=vehicles.findByIdForUpdate(id)
            .filter(v -> v.getOwnerType()==OwnerType.COMPANY && v.getOwnerCompany().getCompanyId().equals(member.getCompany().getCompanyId()))
            .orElseThrow(() -> BusinessException.notFound("회사 차량을 찾을 수 없습니다."));
        if (!vehicle.isApproved()) vehicle.approve(member.getUser());
        return response(vehicle);
    }
    @Transactional(readOnly=true)
    public CompanyVehiclePhotoStore.Photo photo(Long userId,Long id) {
        var company=admin(userId).getCompany();
        vehicles.findById(id).filter(v -> v.getOwnerType()==OwnerType.COMPANY && v.getOwnerCompany().getCompanyId().equals(company.getCompanyId()))
            .orElseThrow(()->BusinessException.notFound("회사 차량을 찾을 수 없습니다."));
        return photos.read(id);
    }
    private CompanyMember admin(Long userId) {
        var member=members.findFirstByUser_UserIdAndStatus(userId,MemberStatus.ACTIVE)
            .filter(m -> m.hasRole(CompanyRole.ADMIN))
            .orElseThrow(() -> BusinessException.forbidden("회사 관리자만 차량을 관리할 수 있습니다."));
        if (!member.getCompany().isApproved()) throw BusinessException.forbidden("회사 인증 후 이용해 주세요.");
        return member;
    }
    private String plate(String input) {
        String plate=Formats.normalizePlate(input);
        if (!Formats.isPlateNumber(plate)) throw BusinessException.badRequest("차량번호 형식을 확인해 주세요.");
        return plate;
    }
    private Response response(Vehicle vehicle) {
        // Actual use takes precedence over a later reservation. Standing vehicle assignments are unrelated.
        var job=jobs.findFirstByVehicle_VehicleIdAndStatusInOrderByAssignedAtDesc(vehicle.getVehicleId(),
            EnumSet.of(AssignmentStatus.DEPARTED,AssignmentStatus.PICKED_UP,AssignmentStatus.DELIVERED)).orElse(null);
        if(job!=null && job.getStatus()==AssignmentStatus.DELIVERED) {
            var loan=loans.find(job.getShipment().getShipmentId());
            if(loan!=null && loan.status().equals("RETURNED")) job=null;
        }
        if (job==null) job=jobs.findFirstByVehicle_VehicleIdAndStatusInOrderByAssignedAtDesc(vehicle.getVehicleId(),
            EnumSet.of(AssignmentStatus.ACCEPTED)).orElse(null);
        if (job==null) job=jobs.findFirstByVehicle_VehicleIdAndStatusInOrderByAssignedAtDesc(vehicle.getVehicleId(),
            EnumSet.of(AssignmentStatus.PENDING)).orElse(null);
        boolean reserved=reservations.hasOpenReservation(vehicle.getVehicleId());
        String status=vehicle.getStatus().name();
        if(job==null && reserved) status="RESERVED";
        if (job!=null) status=(job.getStatus()==AssignmentStatus.PENDING || job.getStatus()==AssignmentStatus.ACCEPTED) ? "BOOKED" : "IN_USE";
        String custodyDriver=loans.custodyDriver(vehicle.getVehicleId());
        if(custodyDriver!=null) status="IN_USE";
        return new Response(vehicle.getVehicleId(),vehicle.getPlateNumber(),vehicle.getVehicleType(),vehicle.getTonnage(),status,
            custodyDriver!=null ? custodyDriver : job!=null && job.getStatus()!=AssignmentStatus.PENDING ? job.getDriver().getUser().getName() : "",
            job!=null || reserved,vehicle.getVerificationStatus().name(),photos.url(vehicle.getVehicleId()));
    }
}
