package com.bootcamp.backend.vehicle.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.bootcamp.backend.vehicle.entity.VehicleAssignment;

public interface VehicleAssignmentRepository extends JpaRepository<VehicleAssignment, Long> {

	/** 이 차의 현재 배정 (ux_vehicle_one_active_assignment 로 최대 1개) */
	Optional<VehicleAssignment> findByVehicle_VehicleIdAndEndedAtIsNull(Long vehicleId);

	/** 이 회원(기사)의 현재 배정 전부 (탈퇴 S6: 배정 종료) */
	List<VehicleAssignment> findByDriver_User_UserIdAndEndedAtIsNull(Long userId);

	/** 이 차가 지금 나에게 배정돼 있는지 */
	boolean existsByVehicle_VehicleIdAndDriver_User_UserIdAndEndedAtIsNull(Long vehicleId, Long userId);
}
