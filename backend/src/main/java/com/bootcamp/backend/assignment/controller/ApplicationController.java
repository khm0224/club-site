package com.bootcamp.backend.assignment.controller;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.assignment.dto.ApplicationResponse;
import com.bootcamp.backend.assignment.dto.ApplyRequest;
import com.bootcamp.backend.assignment.dto.MyApplicationItem;
import com.bootcamp.backend.assignment.entity.ShipmentApplicationStatus;
import com.bootcamp.backend.assignment.service.ApplicationService;
import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.common.security.LoginUser;

import lombok.RequiredArgsConstructor;

/** 기사: 운송 지원 · 철회 · 내 지원 목록 (P3-3, DRIVER 전용 — SecurityConfig C 블록) */
@RestController
@RequiredArgsConstructor
public class ApplicationController {

	private final ApplicationService applicationService;

	/** 본문 { vehicleId?, message? }. 묶음 요청이면 남은 행 중 번호가 가장 작은 행에 지원됨 */
	@PostMapping("/api/requests/{shipmentId}/applications")
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResponse<ApplicationResponse> apply(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "shipmentId") Long shipmentId,
			@RequestBody(required = false) ApplyRequest request) {
		return ApiResponse.ok(applicationService.apply(loginUser.userId(), shipmentId,
				request == null ? new ApplyRequest(null, null) : request), "지원했습니다.");
	}

	@PostMapping("/api/applications/{shipmentApplicationId}/withdraw")
	public ApiResponse<ApplicationResponse> withdraw(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "shipmentApplicationId") Long shipmentApplicationId) {
		return ApiResponse.ok(applicationService.withdraw(loginUser.userId(), shipmentApplicationId),
				"지원을 철회했습니다.");
	}

	/** ?status=PENDING|SELECTED|REJECTED|WITHDRAWN|CANCELLED (없으면 전체)&page=1&size=12 */
	@GetMapping("/api/applications/me")
	public ApiResponse<PageResponse<MyApplicationItem>> mine(@AuthenticationPrincipal LoginUser loginUser,
			@RequestParam(name = "status", required = false) ShipmentApplicationStatus status,
			@RequestParam(name = "page", defaultValue = "1") int page,
			@RequestParam(name = "size", defaultValue = "12") int size) {
		return ApiResponse.ok(applicationService.getMine(loginUser.userId(), status, page, size));
	}
}
