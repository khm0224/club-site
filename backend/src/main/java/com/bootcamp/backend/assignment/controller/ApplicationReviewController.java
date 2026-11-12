package com.bootcamp.backend.assignment.controller;

import java.util.List;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.assignment.dto.ApplicantItem;
import com.bootcamp.backend.assignment.dto.ApplicationResponse;
import com.bootcamp.backend.assignment.dto.RejectRequest;
import com.bootcamp.backend.assignment.dto.SelectRequest;
import com.bootcamp.backend.assignment.dto.SelectResponse;
import com.bootcamp.backend.assignment.entity.ShipmentApplicationStatus;
import com.bootcamp.backend.assignment.service.ApplicationReviewService;
import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.LoginUser;

import lombok.RequiredArgsConstructor;

/**
 * 화주 · 회사 담당자: 지원자 목록 · 선정 · 거절 (P3-4, COMPANY 전용).
 * 목록 GET 은 SecurityConfig 의 /api/requests/** (COMPANY), 선정 · 거절은 /api/applications/*&#47;select · reject (COMPANY)
 */
@RestController
@RequiredArgsConstructor
public class ApplicationReviewController {

	private final ApplicationReviewService reviewService;

	/** ?status=PENDING|SELECTED|REJECTED|WITHDRAWN|CANCELLED (없으면 전체). 쪽 나누기 없음 */
	@GetMapping("/api/requests/{shipmentId}/applications")
	public ApiResponse<List<ApplicantItem>> applicants(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "shipmentId") Long shipmentId,
			@RequestParam(name = "status", required = false) ShipmentApplicationStatus status) {
		return ApiResponse.ok(reviewService.getApplicants(loginUser.userId(), shipmentId, status));
	}

	/** 본문 { vehicleId? }. 배차는 PENDING 으로 생김 (기사 수락은 P3-5) */
	@PostMapping("/api/applications/{shipmentApplicationId}/select")
	public ApiResponse<SelectResponse> select(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "shipmentApplicationId") Long shipmentApplicationId,
			@RequestBody(required = false) SelectRequest request) {
		return ApiResponse.ok(reviewService.select(loginUser.userId(), shipmentApplicationId,
				request == null ? null : request.vehicleId()), "기사를 선정했습니다.");
	}

	/** 본문 { reason } (필수) */
	@PostMapping("/api/applications/{shipmentApplicationId}/reject")
	public ApiResponse<ApplicationResponse> reject(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "shipmentApplicationId") Long shipmentApplicationId,
			@RequestBody(required = false) RejectRequest request) {
		return ApiResponse.ok(reviewService.reject(loginUser.userId(), shipmentApplicationId,
				request == null ? null : request.reason()), "지원을 거절했습니다.");
	}
}
