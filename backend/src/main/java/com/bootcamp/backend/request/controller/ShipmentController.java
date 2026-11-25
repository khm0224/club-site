package com.bootcamp.backend.request.controller;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.common.dto.ReasonRequest;
import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.request.dto.DashboardSummary;
import com.bootcamp.backend.request.dto.EstimateRequest;
import com.bootcamp.backend.request.dto.ShipmentCreateRequest;
import com.bootcamp.backend.request.dto.ShipmentCreateResponse;
import com.bootcamp.backend.request.dto.ShipmentDetailResponse;
import com.bootcamp.backend.request.dto.ShipmentListItem;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.request.service.FeeCalculator;
import com.bootcamp.backend.request.service.ShipmentService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/** 운송 요청 · 회사 (B) */
@RestController
@RequestMapping("/api/requests")
@RequiredArgsConstructor
public class ShipmentController {

	private final ShipmentService shipmentService;
    public record DeliveryTimeRequest(java.time.LocalDateTime deliveryAt) {}
    @org.springframework.web.bind.annotation.PatchMapping("/{shipmentId}/delivery-time")
    public ApiResponse<ShipmentDetailResponse> deliveryTime(@AuthenticationPrincipal LoginUser user,
            @PathVariable("shipmentId") Long id,@RequestBody DeliveryTimeRequest request) {
        return ApiResponse.ok(shipmentService.updateDeliveryTime(user.userId(),id,request.deliveryAt()));
    }

	/** 운임 미리 계산 (로그인 없이도 가능) */
	@PostMapping("/estimate")
	public ApiResponse<FeeCalculator.Breakdown> estimate(@Valid @RequestBody EstimateRequest request) {
		return ApiResponse.ok(shipmentService.estimate(request));
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResponse<ShipmentCreateResponse> create(@AuthenticationPrincipal LoginUser loginUser,
			@Valid @RequestBody ShipmentCreateRequest request) {
		// 기존 shipmentId를 유지하고 실제 등록 인원과 생성된 요청 번호도 돌려줍니다.
		return ApiResponse.ok(shipmentService.createWithResult(loginUser.userId(), request),
				"운송 요청이 등록되었습니다.");
	}

	/** 내 요청 목록 ?status=REQUESTED&keyword=부산&from=2026-11-01T00:00:00&to=2026-12-01T00:00:00&page=1&size=10 */
	@GetMapping
	public ApiResponse<PageResponse<ShipmentListItem>> myList(@AuthenticationPrincipal LoginUser loginUser,
			@RequestParam(name = "status", required = false) ShipmentStatus status,
			@RequestParam(name = "keyword", required = false) String keyword,
			@RequestParam(name = "from", required = false) @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE_TIME) java.time.LocalDateTime from,
			@RequestParam(name = "to", required = false) @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE_TIME) java.time.LocalDateTime to,
			@RequestParam(name = "page", defaultValue = "1") int page,
			@RequestParam(name = "size", defaultValue = "10") int size) {
		return ApiResponse.ok(shipmentService.getMyList(loginUser.userId(), status, keyword, from, to, page, size));
	}

	/** 대시보드 현황 카드 */
	@GetMapping("/summary")
	public ApiResponse<DashboardSummary> summary(@AuthenticationPrincipal LoginUser loginUser) {
		return ApiResponse.ok(shipmentService.getSummary(loginUser.userId()));
	}

	@GetMapping("/{shipmentId}")
	public ApiResponse<ShipmentDetailResponse> detail(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "shipmentId") Long shipmentId) {
		return ApiResponse.ok(shipmentService.getDetail(loginUser.userId(), shipmentId));
	}

	/** 본문 { "reason": "..." } (사유 필수. 1차 화면처럼 본문이 없으면 기본 문구 → ReasonModal 은 P3) */
	@PostMapping("/{shipmentId}/cancel")
	public ApiResponse<Void> cancel(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "shipmentId") Long shipmentId,
			@Valid @RequestBody(required = false) ReasonRequest request) {
		shipmentService.cancel(loginUser.userId(), shipmentId, ReasonRequest.orDefault(request, "화주가 요청을 취소함"));
		return ApiResponse.ok(null, "요청이 취소되었습니다.");
	}
}
