package com.bootcamp.backend.vehicle.controller;

import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.vehicle.dto.VehicleCreateRequest;
import com.bootcamp.backend.vehicle.dto.VehicleResponse;
import com.bootcamp.backend.vehicle.dto.VehicleStatusRequest;
import com.bootcamp.backend.vehicle.service.VehicleService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/** 기사 차량 (C) */
@RestController
@RequestMapping("/api/vehicles")
@RequiredArgsConstructor
public class VehicleController {

	private final VehicleService vehicleService;

	@GetMapping("/me")
	public ApiResponse<List<VehicleResponse>> myVehicles(@AuthenticationPrincipal LoginUser loginUser) {
		return ApiResponse.ok(vehicleService.getMyVehicles(loginUser.userId()));
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResponse<Map<String, Long>> register(@AuthenticationPrincipal LoginUser loginUser,
			@Valid @RequestBody VehicleCreateRequest request) {
		return ApiResponse.ok(Map.of("vehicleId", vehicleService.register(loginUser.userId(), request)), "차량이 등록되었습니다.");
	}

	@PatchMapping("/{vehicleId}/status")
	public ApiResponse<Void> changeStatus(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "vehicleId") Long vehicleId,
			@Valid @RequestBody VehicleStatusRequest request) {
		vehicleService.changeStatus(loginUser.userId(), vehicleId, request.getStatus());
		return ApiResponse.ok(null, "변경되었습니다.");
	}
}
