package com.bootcamp.backend.settlement.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.settlement.dto.PublicPaymentResponse;
import com.bootcamp.backend.settlement.service.PaymentService;

import lombok.RequiredArgsConstructor;

/** 착불 청구 링크 (fee 브랜치). 로그인 없이 토큰으로만 (SecurityConfig permitAll GET /api/public/payments/*) */
@RestController
@RequestMapping("/api/public/payments")
@RequiredArgsConstructor
public class PublicPaymentController {

	private final PaymentService paymentService;

	@GetMapping("/{token}")
	public ApiResponse<PublicPaymentResponse> view(@PathVariable(name = "token") String token) {
		return ApiResponse.ok(paymentService.publicView(token));
	}
}
