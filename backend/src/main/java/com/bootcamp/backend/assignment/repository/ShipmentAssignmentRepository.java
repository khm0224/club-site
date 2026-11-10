package com.bootcamp.backend.assignment.repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentAssignment;

/** 배차 저장소 (1차 DispatchRepository) */
public interface ShipmentAssignmentRepository extends JpaRepository<ShipmentAssignment, Long> {

	/** 요청의 현재 배차 (REJECTED · CANCELLED 가 아닌 행, 요청당 1건 = ux_assignment_one_active_per_shipment) */
	@EntityGraph(attributePaths = { "driver", "driver.user", "vehicle" })
	Optional<ShipmentAssignment> findFirstByShipment_ShipmentIdAndStatusNotInOrderByShipmentAssignmentIdDesc(
			Long shipmentId, Collection<AssignmentStatus> statuses);

	/** 목록 화면에서 여러 요청의 기사 이름을 한 번에 가져올 때 */
	@EntityGraph(attributePaths = { "driver", "driver.user" })
	List<ShipmentAssignment> findByShipment_ShipmentIdInAndStatusNotIn(Collection<Long> shipmentIds,
			Collection<AssignmentStatus> statuses);

	/** 이 차로 진행 중인 배차가 있는지 (미승인 차 인수 전 확인) */
	boolean existsByVehicle_VehicleIdAndStatusIn(Long vehicleId, Collection<AssignmentStatus> statuses);

	/** 이 회원(기사)에게 이 상태의 배차가 있는지 (탈퇴 S6 차단) */
	boolean existsByDriver_User_UserIdAndStatusIn(Long userId, Collection<AssignmentStatus> statuses);

	// ===== 기사: 내 운송 =====
	@EntityGraph(attributePaths = { "shipment", "shipment.senderCompany", "vehicle" })
	Page<ShipmentAssignment> findByDriver_DriverId(Long driverId, Pageable pageable);

	@EntityGraph(attributePaths = { "shipment", "shipment.senderCompany", "vehicle" })
	Page<ShipmentAssignment> findByDriver_DriverIdAndStatusIn(Long driverId, Collection<AssignmentStatus> statuses,
			Pageable pageable);

	@EntityGraph(attributePaths = { "shipment", "shipment.senderCompany", "vehicle" })
	List<ShipmentAssignment> findByDriver_DriverIdAndStatusInOrderByAssignedAtAsc(Long driverId,
			Collection<AssignmentStatus> statuses);

	@EntityGraph(attributePaths = { "shipment", "shipment.senderCompany", "vehicle", "driver", "driver.user" })
	Optional<ShipmentAssignment> findWithAllByShipmentAssignmentId(Long shipmentAssignmentId);
}
