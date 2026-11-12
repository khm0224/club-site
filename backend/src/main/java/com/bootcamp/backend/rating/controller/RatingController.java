package com.bootcamp.backend.rating.controller;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.rating.dto.RatingItem;
import com.bootcamp.backend.rating.dto.RatingRequest;
import com.bootcamp.backend.rating.dto.RatingStatus;
import com.bootcamp.backend.rating.dto.RatingSummary;
import com.bootcamp.backend.rating.service.RatingService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * P6-3 평가. 주소마다 권한은 SecurityConfig 그대로:
 * /api/assignments/** = 기사, /api/requests/** = 화주, /api/users/{id}/ratings/summary = 로그인한 누구나
 */
@RestController
@RequiredArgsConstructor
public class RatingController {

	private final RatingService ratingService;

	// ===== 기사 → 화주 =====

	@GetMapping("/api/assignments/{assignmentId}/rating")
	public ApiResponse<RatingStatus> driverStatus(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "assignmentId") Long assignmentId) {
		return ApiResponse.ok(ratingService.statusForDriver(loginUser.userId(), assignmentId));
	}

	@PostMapping("/api/assignments/{assignmentId}/rating")
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResponse<RatingItem> rateShipper(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "assignmentId") Long assignmentId, @Valid @RequestBody RatingRequest request) {
		return ApiResponse.ok(ratingService.rateShipper(loginUser.userId(), assignmentId, request), "평가를 남겼습니다.");
	}

	// ===== 화주 → 기사 =====

	@GetMapping("/api/requests/{shipmentId}/rating")
	public ApiResponse<RatingStatus> shipperStatus(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "shipmentId") Long shipmentId) {
		return ApiResponse.ok(ratingService.statusForShipper(loginUser.userId(), shipmentId));
	}

	@PostMapping("/api/requests/{shipmentId}/rating")
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResponse<RatingItem> rateDriver(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "shipmentId") Long shipmentId, @Valid @RequestBody RatingRequest request) {
		return ApiResponse.ok(ratingService.rateDriver(loginUser.userId(), shipmentId, request), "평가를 남겼습니다.");
	}

	// ===== 요약 =====

	@GetMapping("/api/users/{userId}/ratings/summary")
	public ApiResponse<RatingSummary> summary(@PathVariable(name = "userId") Long userId) {
		return ApiResponse.ok(ratingService.summary(userId));
	}
}
