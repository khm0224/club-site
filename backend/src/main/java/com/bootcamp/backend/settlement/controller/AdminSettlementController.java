package com.bootcamp.backend.settlement.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.common.dto.ReasonRequest;
import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.settlement.dto.FareChangeRequest;
import com.bootcamp.backend.settlement.dto.SettlementResponse;
import com.bootcamp.backend.settlement.service.SettlementService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/** 관리자 정산 (ADMIN 전용 — SecurityConfig 의 /api/admin/**, P6-1) */
@RestController
@RequestMapping("/api/admin/settlements")
@RequiredArgsConstructor
public class AdminSettlementController {

	private final SettlementService settlementService;

	/** ?status=PENDING,CONFIRMED&page=1&size=20 (status 비우면 전체) */
	@GetMapping
	public ApiResponse<PageResponse<SettlementResponse>> list(
			@RequestParam(name = "status", required = false) String status,
			@RequestParam(name = "page", defaultValue = "1") int page,
			@RequestParam(name = "size", defaultValue = "20") int size) {
		return ApiResponse.ok(settlementService.getAll(status, page, size));
	}

	/** 확정 전 운임 고치기 { fareAmount } → 수수료 · 지급액 다시 계산 */
	@PostMapping("/{settlementId}/fare")
	public ApiResponse<SettlementResponse> changeFare(@PathVariable(name = "settlementId") Long settlementId,
			@Valid @RequestBody FareChangeRequest request) {
		return ApiResponse.ok(settlementService.changeFare(settlementId, request.fareAmount()), "운임을 고쳤습니다.");
	}

	@PostMapping("/{settlementId}/confirm")
	public ApiResponse<SettlementResponse> confirm(@PathVariable(name = "settlementId") Long settlementId) {
		return ApiResponse.ok(settlementService.confirm(settlementId), "정산 금액을 확정했습니다.");
	}

	@PostMapping("/{settlementId}/pay")
	public ApiResponse<SettlementResponse> pay(@PathVariable(name = "settlementId") Long settlementId) {
		return ApiResponse.ok(settlementService.pay(settlementId), "지급 완료로 바꿨습니다.");
	}

	/** 본문 { reason } 필수 */
	@PostMapping("/{settlementId}/hold")
	public ApiResponse<SettlementResponse> hold(@PathVariable(name = "settlementId") Long settlementId,
			@Valid @RequestBody(required = false) ReasonRequest request) {
		return ApiResponse.ok(settlementService.hold(settlementId, request == null ? null : request.reason()),
				"정산을 보류했습니다.");
	}

	/** 본문 { reason } 필수 */
	@PostMapping("/{settlementId}/cancel")
	public ApiResponse<SettlementResponse> cancel(@PathVariable(name = "settlementId") Long settlementId,
			@Valid @RequestBody(required = false) ReasonRequest request) {
		return ApiResponse.ok(settlementService.cancel(settlementId, request == null ? null : request.reason()),
				"정산을 취소했습니다.");
	}
}
