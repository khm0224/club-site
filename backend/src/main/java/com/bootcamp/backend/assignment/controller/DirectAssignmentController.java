package com.bootcamp.backend.assignment.controller;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.assignment.dto.AssignableDriverItem;
import com.bootcamp.backend.assignment.dto.DirectAssignRequest;
import com.bootcamp.backend.assignment.dto.DirectAssignResponse;
import com.bootcamp.backend.assignment.service.DirectAssignmentService;
import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.LoginUser;

import lombok.RequiredArgsConstructor;

/**
 * 회사 담당자 (ADMIN · DISPATCHER): 회사 요청 직접 배차 · 후보 기사 목록 (P3-5b).
 * 두 경로 모두 SecurityConfig 의 /api/requests/** (COMPANY)
 */
@RestController
@RequiredArgsConstructor
public class DirectAssignmentController {

	private final DirectAssignmentService directService;

	/** 본문 { driverId, vehicleId? }. 배차는 PENDING 으로 생기고 기사가 수락 · 거절 (P3-5) */
	@PostMapping("/api/requests/{shipmentId}/assignments")
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResponse<DirectAssignResponse> assign(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "shipmentId") Long shipmentId,
			@RequestBody(required = false) DirectAssignRequest request) {
		return ApiResponse.ok(directService.assign(loginUser.userId(), shipmentId,
				request == null ? null : request.driverId(), request == null ? null : request.vehicleId()),
				"배차를 요청했습니다.");
	}

	@GetMapping("/api/requests/{shipmentId}/assignable-drivers")
	public ApiResponse<List<AssignableDriverItem>> assignableDrivers(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "shipmentId") Long shipmentId) {
		return ApiResponse.ok(directService.getAssignableDrivers(loginUser.userId(), shipmentId));
	}
}
