package com.bootcamp.backend.vehicle.service;

import java.util.List;

import com.bootcamp.backend.vehicle.dto.VehicleCreateRequest;
import com.bootcamp.backend.vehicle.dto.VehicleDetailsRequest;
import com.bootcamp.backend.vehicle.dto.VehicleResponse;
import com.bootcamp.backend.vehicle.entity.VehicleStatus;

public interface VehicleService {

	/** 내 명의 차 + 나에게 배정된 차 (미승인 포함) */
	List<VehicleResponse> getMyVehicles(Long userId);

	/** 등록 + 검증 (승인 기사만). 같은 번호의 미승인 차가 있으면 검증 통과 시 인수 */
	VehicleResponse register(Long userId, VehicleCreateRequest request);

	/** 기존 미승인 차 재검증 */
	VehicleResponse verify(Long userId, Long vehicleId);

	void changeStatus(Long userId, Long vehicleId, VehicleStatus status);

	/** 리프트 · 적재함 크기 수정 (P3-7). 보낸 값으로 통째로 바꿈 */
	VehicleResponse changeDetails(Long userId, Long vehicleId, VehicleDetailsRequest request);
}
