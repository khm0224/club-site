package com.bootcamp.backend.vehicle.service;

import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.repository.UserRepository;
import com.bootcamp.backend.vehicle.dto.VehicleCreateRequest;
import com.bootcamp.backend.vehicle.dto.VehicleResponse;
import com.bootcamp.backend.vehicle.entity.Vehicle;
import com.bootcamp.backend.vehicle.entity.VehicleStatus;
import com.bootcamp.backend.vehicle.repository.VehicleRepository;

import lombok.RequiredArgsConstructor;

@Service
@Transactional
@RequiredArgsConstructor
public class VehicleServiceImpl implements VehicleService {

	private final VehicleRepository vehicleRepository;
	private final UserRepository userRepository;

	@Override
	@Transactional(readOnly = true)
	public List<VehicleResponse> getMyVehicles(Long userId) {
		return vehicleRepository.findByOwnerUser_UserIdOrderByVehicleIdDesc(userId).stream()
				.map(VehicleResponse::from)
				.toList();
	}

	@Override
	public Long register(Long userId, VehicleCreateRequest req) {
		String plate = req.getPlateNumber().replace(" ", "");
		if (vehicleRepository.existsByPlateNumber(plate)) {
			throw BusinessException.conflict("이미 등록된 차량 번호입니다.");
		}
		User owner = userRepository.getReferenceById(userId);
		return vehicleRepository.save(Vehicle.ofDriver(owner, plate, req.getVehicleType(), req.getTonnage()))
				.getVehicleId();
	}

	@Override
	public void changeStatus(Long userId, Long vehicleId, VehicleStatus status) {
		Vehicle vehicle = vehicleRepository.findById(vehicleId)
				.orElseThrow(() -> BusinessException.notFound("차량을 찾을 수 없습니다."));
		if (vehicle.getOwnerUser() == null || !vehicle.getOwnerUser().getUserId().equals(userId)) {
			throw BusinessException.forbidden("내 차량만 변경할 수 있습니다.");
		}
		vehicle.changeStatus(status);
	}
}
