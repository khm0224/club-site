package com.bootcamp.backend.assignment.service;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentApplication;
import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;
import com.bootcamp.backend.history.service.StatusHistoryService;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.user.entity.Company;
import com.bootcamp.backend.user.entity.CompanyMember;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.entity.MemberStatus;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.repository.CompanyMemberRepository;
import com.bootcamp.backend.vehicle.entity.OwnerType;
import com.bootcamp.backend.vehicle.entity.Vehicle;

import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;

/**
 * 배차 한 건 만들기 (배차 생성 함수 하나): P3-4 지원서 선정 · P3-5 회사 직접 배차 · P5 정기 우선 제안 수락이 같이 씀.
 * 부르는 쪽이 먼저: 요청 행(묶음이면 기준 행 → 대상 행) · 기사 행 · 차량 행을 잠그고 EligibilityService.assertEligible 통과,
 *   지원서 선정이면 지원서를 SELECTED(확정 차량)로 바꿔 둠.
 * 여기서: 운송 수행 사업체 · 소속 정하기 → 배차 INSERT (요청 REQUESTED → ASSIGNED) → 이력 2행 (요청 · 배차)
 * 운송 수행 사업체: 회사 명의 차 = 그 회사 + 기사의 그 회사 ACTIVE 소속, 본인 차 = 기사 본인 사업체 (없으면 NULL = 개인)
 */
@Component
@RequiredArgsConstructor
public class AssignmentCreator {

	private final ShipmentAssignmentRepository assignmentRepository;
	private final CompanyMemberRepository companyMemberRepository;
	private final StatusHistoryService statusHistoryService;
	private final EntityManager entityManager;
    private final com.bootcamp.backend.vehicle.service.CompanyVehicleReservationService vehicleReservations;
    private final com.bootcamp.backend.vehicle.service.CompanyVehicleLoanService vehicleLoans;

	/** initial = PENDING (선정 · 직접 배차 → 기사가 수락 · 거절) 또는 ACCEPTED (정기 제안 수락) */
	@Transactional(propagation = Propagation.MANDATORY)
	public ShipmentAssignment create(Shipment lockedShipment, Driver lockedDriver, Vehicle lockedVehicle,
			ShipmentApplication selectedOrNull, Long assignedByUserId, AssignmentStatus initial) {
        vehicleReservations.finalizeVehicle(lockedShipment,lockedVehicle,selectedOrNull==null ? null : selectedOrNull.getVehicleUsageType());
		if (selectedOrNull != null) {
			// 복합 FK (지원서, 요청, 기사, 차량 → 화물_ver18.sql 배차 FK) 는 INSERT 때 바로 검사됨.
			// Hibernate 는 IDENTITY 배차 INSERT 를 바로 보내고 지원서 UPDATE(확정 차량 · 옮긴 행)는 나중에 보내므로 먼저 flush
			entityManager.flush();
		}
		Company carrier;
		CompanyMember member = null;
		if (lockedVehicle.getOwnerType() == OwnerType.COMPANY) {
			carrier = lockedVehicle.getOwnerCompany();
			member = companyMemberRepository
					.findByUser_UserIdAndStatus(lockedDriver.getUser().getUserId(), MemberStatus.ACTIVE).stream()
					.filter(m -> m.getCompany().getCompanyId().equals(carrier.getCompanyId())).findFirst()
					.orElse(null);
		} else {
			carrier = lockedDriver.getIndependentBusinessCompany();
		}
		var assignee = new ShipmentAssignment.Assignee(lockedDriver, lockedVehicle, carrier, member);
		User assignedBy = entityManager.getReference(User.class, assignedByUserId);

		ShipmentStatus before = lockedShipment.getStatus();
		ShipmentAssignment assignment = switch (initial) {
			case PENDING -> ShipmentAssignment.pending(lockedShipment, assignee, selectedOrNull, assignedBy);
			case ACCEPTED -> ShipmentAssignment.accepted(lockedShipment, assignee, selectedOrNull, assignedBy);
			default -> throw new IllegalArgumentException("배차는 PENDING 또는 ACCEPTED 로만 만듭니다: " + initial);
		};
		assignmentRepository.save(assignment);
        vehicleLoans.bind(assignment);
		statusHistoryService.recordShipment(lockedShipment, before, assignedByUserId, null);
		statusHistoryService.recordAssignment(assignment, null, assignedByUserId, null);
		return assignment;
	}
}
