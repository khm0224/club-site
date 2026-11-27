package com.bootcamp.backend.settlement.controller;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.report.service.AdminGuard;
import com.bootcamp.backend.settlement.dto.AdminPaymentItem;
import com.bootcamp.backend.settlement.service.PaymentService;

import lombok.RequiredArgsConstructor;

/** 관리자 수금 (fee 브랜치): 화주 · 착불 수하인 입금 확인 */
@RestController
@RequestMapping("/api/admin/payments")
@RequiredArgsConstructor
public class AdminPaymentController {

	private final PaymentService paymentService;
	private final AdminGuard adminGuard;

	/** ?status=WAITING(기본) | PAID &method=PREPAID|RECEIPT|COD(없으면 전체) &page=1&size=20 */
	@GetMapping
	public ApiResponse<PageResponse<AdminPaymentItem>> list(@AuthenticationPrincipal LoginUser loginUser,
			@RequestParam(name = "status", required = false) String status,
			@RequestParam(name = "method", required = false) String method,
			@RequestParam(name = "page", defaultValue = "1") int page,
			@RequestParam(name = "size", defaultValue = "20") int size) {
		adminGuard.requireAdmin(loginUser.userId());
		try {
			return ApiResponse.ok(paymentService.list(status, method, page, size));
		} catch (IllegalArgumentException e) {
			throw com.bootcamp.backend.common.exception.BusinessException.badRequest("결제 방식은 PREPAID · RECEIPT · COD 중 하나예요.");
		}
	}

	@GetMapping("/count")
	public ApiResponse<Long> count(@AuthenticationPrincipal LoginUser loginUser) {
		adminGuard.requireAdmin(loginUser.userId());
		return ApiResponse.ok(paymentService.countWaiting());
	}

	@PostMapping("/{shipmentId}/confirm")
	public ApiResponse<AdminPaymentItem> confirm(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "shipmentId") Long shipmentId) {
		adminGuard.requireAdmin(loginUser.userId());
		return ApiResponse.ok(paymentService.confirm(shipmentId), "입금을 확인했습니다.");
	}
}
