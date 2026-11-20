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
public class CompanyVehicleService {
    private final VehicleRepository vehicles;
    private final VehicleAssignmentRepository assignments;
    private final CompanyMemberRepository members;
    private final DriverRepository drivers;
    private final ShipmentAssignmentRepository jobs;

    public record Request(@NotBlank @Size(max=20) String plate,
        @NotNull VehicleType type, @NotNull @DecimalMin("0.01") @DecimalMax("99.99") @Digits(integer=2,fraction=2) BigDecimal tonnage,
        @NotNull VehicleStatus status, @Positive Long driverMemberId) {}
    public record Response(Long id, String plate, VehicleType type, BigDecimal tonnage, String status,
        Long driverMemberId, String driver, boolean busy, String verificationStatus) {}
    public record DriverOption(Long id, String name) {}

    @Transactional(readOnly=true)
    public List<Response> list(Long userId) {
        var company = admin(userId).getCompany();
        return vehicles.findByOwnerCompany_CompanyIdOrderByVehicleIdDesc(company.getCompanyId()).stream()
            .map(this::response).toList();
    }
    @Transactional(readOnly=true)
    public List<DriverOption> driverOptions(Long userId) {
        var company = admin(userId).getCompany();
        return members.findByCompanyAndStatusAndRole(company.getCompanyId(),MemberStatus.ACTIVE,CompanyRole.DRIVER)
            .stream().filter(m -> drivers.findByUser_UserId(m.getUser().getUserId()).map(Driver::isApproved).orElse(false))
            .map(m -> new DriverOption(m.getCompanyMemberId(),m.getUser().getName())).toList();
    }
    public Response create(Long userId, Request request) {
        var company = admin(userId).getCompany();
        String plate = plate(request.plate());
        if (vehicles.existsByPlateNumber(plate)) throw BusinessException.conflict("이미 등록된 차량 번호입니다.");
        var vehicle = Vehicle.ofCompany(company,plate,request.type(),request.tonnage());
        vehicle.changeStatus(request.status());
        // Manual entry is not proof of ownership. Keep NOT_APPROVED until the existing verification flow passes.
        vehicles.saveAndFlush(vehicle);
        assign(vehicle,request.driverMemberId());
        return response(vehicle);
    }
    public Response update(Long userId, Long id, Request request) {
        var company = admin(userId).getCompany();
        var vehicle = vehicles.findByIdForUpdate(id)
            .filter(v -> v.getOwnerType()==OwnerType.COMPANY && v.getOwnerCompany().getCompanyId().equals(company.getCompanyId()))
            .orElseThrow(() -> BusinessException.notFound("회사 차량을 찾을 수 없습니다."));
        if (jobs.existsByVehicle_VehicleIdAndStatusIn(id,ShipmentAssignment.IN_PROGRESS))
            throw BusinessException.conflict("배차 진행 중인 차량은 정보를 변경할 수 없습니다.");
        if (!vehicle.getPlateNumber().equals(plate(request.plate())))
            throw BusinessException.badRequest("등록된 차번은 변경할 수 없습니다. 다른 차량은 새로 등록해 주세요.");
        if (vehicle.isApproved() && (vehicle.getVehicleType()!=request.type() || vehicle.getTonnage().compareTo(request.tonnage())!=0))
            throw BusinessException.badRequest("승인된 차량의 차종·톤수는 변경할 수 없습니다.");
        vehicle.changeSpec(request.type(),request.tonnage());
        vehicle.changeStatus(request.status());
        assign(vehicle,request.driverMemberId());
        return response(vehicle);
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
    private void assign(Vehicle vehicle, Long memberId) {
        CompanyMember member=null;
        Driver driver=null;
        if (memberId!=null) {
            member=members.findByIdForUpdate(memberId)
                .filter(m -> m.getCompany().getCompanyId().equals(vehicle.getOwnerCompany().getCompanyId())
                    && m.getStatus()==MemberStatus.ACTIVE && m.hasRole(CompanyRole.DRIVER))
                .orElseThrow(() -> BusinessException.badRequest("현재 회사의 재직 중인 기사를 선택해 주세요."));
            driver=drivers.findByUser_UserId(member.getUser().getUserId()).filter(Driver::isApproved)
                .orElseThrow(() -> BusinessException.badRequest("인증된 기사를 선택해 주세요."));
        }
        var current=assignments.findByVehicle_VehicleIdAndEndedAtIsNull(vehicle.getVehicleId()).orElse(null);
        if (current!=null && member!=null && current.getCompanyMember()!=null
            && current.getCompanyMember().getCompanyMemberId().equals(memberId)) return;
        if (current!=null) { current.end(); assignments.flush(); }
        if (member!=null) assignments.saveAndFlush(VehicleAssignment.assign(vehicle,driver,member));
    }
    private Response response(Vehicle vehicle) {
        var assignment=assignments.findByVehicle_VehicleIdAndEndedAtIsNull(vehicle.getVehicleId()).orElse(null);
        var job=jobs.findFirstByVehicle_VehicleIdAndStatusInOrderByAssignedAtDesc(vehicle.getVehicleId(),ShipmentAssignment.IN_PROGRESS).orElse(null);
        String status=vehicle.getStatus().name();
        if (job!=null) status=(job.getStatus()==AssignmentStatus.PENDING || job.getStatus()==AssignmentStatus.ACCEPTED) ? "BOOKED" : "IN_USE";
        return new Response(vehicle.getVehicleId(),vehicle.getPlateNumber(),vehicle.getVehicleType(),vehicle.getTonnage(),status,
            assignment==null || assignment.getCompanyMember()==null ? null : assignment.getCompanyMember().getCompanyMemberId(),
            job!=null ? job.getDriver().getUser().getName() : assignment==null ? "" : assignment.getDriver().getUser().getName(),
            job!=null,vehicle.getVerificationStatus().name());
    }
}
