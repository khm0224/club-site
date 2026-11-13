package com.bootcamp.backend.vehicle.controller;

import java.util.List;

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
import com.bootcamp.backend.vehicle.dto.VehicleDetailsRequest;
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

	/** 등록 + 검증 (승인 기사만). 응답의 vehicleId 는 기존과 같음 + 명의 · 승인 상태 */
	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResponse<VehicleResponse> register(@AuthenticationPrincipal LoginUser loginUser,
			@Valid @RequestBody VehicleCreateRequest request) {
		return ApiResponse.ok(vehicleService.register(loginUser.userId(), request), "차량이 등록되었습니다.");
	}

	/** 기존 미승인 차 재검증 */
	@PostMapping("/{vehicleId}/verify")
	public ApiResponse<VehicleResponse> verify(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "vehicleId") Long vehicleId) {
		return ApiResponse.ok(vehicleService.verify(loginUser.userId(), vehicleId), "차량 검증이 완료되었습니다.");
	}

	/** P3-7: 리프트 · 적재함 크기 수정 (차종 · 톤수 · 번호는 못 바꿈) */
	@PatchMapping("/{vehicleId}/details")
	public ApiResponse<VehicleResponse> changeDetails(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "vehicleId") Long vehicleId,
			@Valid @RequestBody VehicleDetailsRequest request) {
		return ApiResponse.ok(vehicleService.changeDetails(loginUser.userId(), vehicleId, request), "수정되었습니다.");
	}

	@PatchMapping("/{vehicleId}/status")
	public ApiResponse<Void> changeStatus(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "vehicleId") Long vehicleId,
			@Valid @RequestBody VehicleStatusRequest request) {
		vehicleService.changeStatus(loginUser.userId(), vehicleId, request.getStatus());
		return ApiResponse.ok(null, "변경되었습니다.");
	}
}
