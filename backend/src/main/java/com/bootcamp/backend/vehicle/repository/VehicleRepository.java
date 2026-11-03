package com.bootcamp.backend.vehicle.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.bootcamp.backend.vehicle.entity.Vehicle;

public interface VehicleRepository extends JpaRepository<Vehicle, Long> {

	List<Vehicle> findByOwnerUser_UserIdOrderByVehicleIdDesc(Long userId);

	boolean existsByPlateNumber(String plateNumber);
}
