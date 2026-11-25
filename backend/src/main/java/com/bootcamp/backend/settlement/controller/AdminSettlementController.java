package com.bootcamp.backend.settlement.controller;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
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
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.report.service.AdminGuard;
import com.bootcamp.backend.settlement.dto.FareChangeRequest;
import com.bootcamp.backend.settlement.dto.SettlementResponse;
import com.bootcamp.backend.settlement.service.SettlementService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * 관리자 정산 (ADMIN 전용 — SecurityConfig 의 /api/admin/**, P6-1).
 * 돈이 오가는 작업이라 실행 직전에 AdminGuard 로 DB 의 관리자 표시를 한 번 더 확인함 (신고 · 제재와 같은 방식)
 */
@RestController
@RequestMapping("/api/admin/settlements")
@RequiredArgsConstructor
public class AdminSettlementController {

	private final SettlementService settlementService;
	private final AdminGuard adminGuard;

	/** ?status=PENDING,CONFIRMED&page=1&size=20 (status 비우면 전체) */
	@GetMapping
	public ApiResponse<PageResponse<SettlementResponse>> list(@AuthenticationPrincipal LoginUser loginUser,
			@RequestParam(name = "status", required = false) String status,
			@RequestParam(name = "page", defaultValue = "1") int page,
			@RequestParam(name = "size", defaultValue = "20") int size) {
		adminGuard.requireAdmin(loginUser.userId());
		return ApiResponse.ok(settlementService.getAll(status, page, size));
	}

	/** 확정 전 운임 고치기 { fareAmount } → 수수료 · 지급액 다시 계산 */
	@PostMapping("/{settlementId}/fare")
	public ApiResponse<SettlementResponse> changeFare(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "settlementId") Long settlementId,
			@Valid @RequestBody FareChangeRequest request) {
		adminGuard.requireAdmin(loginUser.userId());
		return ApiResponse.ok(settlementService.changeFare(settlementId, request.fareAmount()), "운임을 고쳤습니다.");
	}

	@PostMapping("/{settlementId}/confirm")
	public ApiResponse<SettlementResponse> confirm(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "settlementId") Long settlementId) {
		adminGuard.requireAdmin(loginUser.userId());
		return ApiResponse.ok(settlementService.confirm(settlementId), "정산 금액을 확정했습니다.");
	}

	@PostMapping("/{settlementId}/pay")
	public ApiResponse<SettlementResponse> pay(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "settlementId") Long settlementId) {
		adminGuard.requireAdmin(loginUser.userId());
		return ApiResponse.ok(settlementService.pay(settlementId), "지급 완료로 바꿨습니다.");
	}

	/** 본문 { reason } 필수 */
	@PostMapping("/{settlementId}/hold")
	public ApiResponse<SettlementResponse> hold(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "settlementId") Long settlementId,
			@Valid @RequestBody(required = false) ReasonRequest request) {
		adminGuard.requireAdmin(loginUser.userId());
		return ApiResponse.ok(settlementService.hold(settlementId, request == null ? null : request.reason()),
				"정산을 보류했습니다.");
	}

	/** 본문 { reason } 필수 */
	@PostMapping("/{settlementId}/cancel")
	public ApiResponse<SettlementResponse> cancel(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "settlementId") Long settlementId,
			@Valid @RequestBody(required = false) ReasonRequest request) {
		adminGuard.requireAdmin(loginUser.userId());
		return ApiResponse.ok(settlementService.cancel(settlementId, request == null ? null : request.reason()),
				"정산을 취소했습니다.");
	}
}
