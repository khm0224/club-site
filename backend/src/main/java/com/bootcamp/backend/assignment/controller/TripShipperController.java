package com.bootcamp.backend.assignment.controller;

import java.util.List;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.assignment.dto.AssignmentResponse;
import com.bootcamp.backend.assignment.dto.VisitItem;
import com.bootcamp.backend.assignment.service.TripService;
import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.LoginUser;

import lombok.RequiredArgsConstructor;

/**
 * 화주 쪽 운행 (P4-4 · P4-5, COMPANY 전용 — SecurityConfig 의 /api/requests/**).
 * 요청 상세에서 지점별 진행을 보고, 하차가 끝나면 완료 확인.
 */
@RestController
@RequestMapping("/api/requests")
@RequiredArgsConstructor
public class TripShipperController {

	private final TripService tripService;

	/** 지금 배차의 지점별 진행 (출발 전이면 빈 목록) */
	@GetMapping("/{shipmentId}/visits")
	public ApiResponse<List<VisitItem>> visits(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "shipmentId") Long shipmentId) {
		return ApiResponse.ok(tripService.getVisitsForShipper(loginUser.userId(), shipmentId));
	}

	/** 완료 확인: DELIVERED → COMPLETED */
	@PostMapping("/{shipmentId}/confirm")
	public ApiResponse<AssignmentResponse> confirm(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "shipmentId") Long shipmentId) {
		return ApiResponse.ok(tripService.confirm(loginUser.userId(), shipmentId), "운송 완료를 확인했습니다.");
	}
}
