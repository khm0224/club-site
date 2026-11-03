package com.bootcamp.backend.vehicle.service;

import java.util.List;

import com.bootcamp.backend.vehicle.dto.VehicleCreateRequest;
import com.bootcamp.backend.vehicle.dto.VehicleResponse;
import com.bootcamp.backend.vehicle.entity.VehicleStatus;

public interface VehicleService {

	List<VehicleResponse> getMyVehicles(Long userId);

	Long register(Long userId, VehicleCreateRequest request);

	void changeStatus(Long userId, Long vehicleId, VehicleStatus status);
}
