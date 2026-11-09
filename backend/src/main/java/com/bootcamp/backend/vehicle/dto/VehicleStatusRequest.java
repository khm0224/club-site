package com.bootcamp.backend.vehicle.dto;

import com.bootcamp.backend.vehicle.entity.VehicleStatus;

import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@NoArgsConstructor
public class VehicleStatusRequest {

	@NotNull(message = "상태를 선택해 주세요.")
	private VehicleStatus status;
}
