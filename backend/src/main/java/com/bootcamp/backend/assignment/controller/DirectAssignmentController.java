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
import com.bootcamp.backend.assignment.dto.AssignmentResponse;
import com.bootcamp.backend.assignment.dto.DirectAssignResponse;
import com.bootcamp.backend.assignment.service.AssignmentDecisionService;
import com.bootcamp.backend.assignment.service.DirectAssignmentService;
import com.bootcamp.backend.common.dto.ReasonRequest;
import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.LoginUser;

import lombok.RequiredArgsConstructor;

/**
 * 회사 담당자 (ADMIN · DISPATCHER): 회사 요청 직접 배차 · 후보 기사 목록 (P3-5b) + 배차 취소 (P3-6a, 개인 요청은 보낸 사람).
 * 세 경로 모두 SecurityConfig 의 /api/requests/** (COMPANY)
 */
@RestController
@RequiredArgsConstructor
public class DirectAssignmentController {

	private final DirectAssignmentService directService;
	private final AssignmentDecisionService decisionService;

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

	/**
	 * P3-6a 회사(요청자) 쪽 배차 취소: 출발 전(PENDING · ACCEPTED). 본문 { reason } 필수 (500자까지).
	 * 직접 배차 · 지원서 선정 배차 모두. 처리는 기사 취소와 같은 AssignmentDecisionService 트랜잭션
	 */
	@PostMapping("/api/requests/{shipmentId}/assignments/{assignmentId}/cancel")
	public ApiResponse<AssignmentResponse> cancel(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "shipmentId") Long shipmentId,
			@PathVariable(name = "assignmentId") Long assignmentId,
			@RequestBody(required = false) ReasonRequest request) {
		return ApiResponse.ok(decisionService.cancelByCompany(loginUser.userId(), shipmentId, assignmentId,
				request == null ? null : request.reason()), "배차를 취소했습니다.");
	}
}
