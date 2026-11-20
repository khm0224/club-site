package com.bootcamp.backend.settlement.controller;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.settlement.dto.SettlementResponse;
import com.bootcamp.backend.settlement.dto.SettlementSummaryResponse;
import com.bootcamp.backend.settlement.service.SettlementService;

import lombok.RequiredArgsConstructor;

/** 기사 정산 내역 (DRIVER 전용, P6-1) */
@RestController
@RequestMapping("/api/settlements")
@RequiredArgsConstructor
public class SettlementController {

	private final SettlementService settlementService;

	/** 내 정산 ?page=1&size=10 (최신순) */
	@GetMapping("/me")
	public ApiResponse<PageResponse<SettlementResponse>> mine(@AuthenticationPrincipal LoginUser loginUser,
			@RequestParam(name = "page", defaultValue = "1") int page,
			@RequestParam(name = "size", defaultValue = "10") int size) {
		return ApiResponse.ok(settlementService.getMine(loginUser.userId(), page, size));
	}

	/** 내 정산 전체 합계 (D-30): 받을 돈 · 받은 돈 · 상태별 건수. 목록 쪽과 상관없이 전부 */
	@GetMapping("/me/summary")
	public ApiResponse<SettlementSummaryResponse> mySummary(@AuthenticationPrincipal LoginUser loginUser) {
		return ApiResponse.ok(settlementService.getMySummary(loginUser.userId()));
	}
}
