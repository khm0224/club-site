package com.bootcamp.backend.assignment.controller;

import java.util.List;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.assignment.dto.AssignmentResponse;
import com.bootcamp.backend.assignment.dto.VisitCompleteRequest;
import com.bootcamp.backend.assignment.dto.VisitItem;
import com.bootcamp.backend.assignment.service.AssignmentService;
import com.bootcamp.backend.assignment.service.TripService;
import com.bootcamp.backend.common.dto.ReasonRequest;
import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.common.security.LoginUser;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * 기사 운행 진행 · 내역 (DRIVER 전용). 주소는 1차와 같음.
 * P4-4: 출발 · 지점별 도착 · 완료(/visits/...)는 TripService. 화주 완료 확인은 TripShipperController (/api/requests/{id}/confirm).
 */
@RestController
@RequestMapping("/api/assignments")
@RequiredArgsConstructor
public class AssignmentController {

	private final AssignmentService assignmentService;
	private final TripService tripService;

	/** 내 운송 내역 ?filter=ALL|ACTIVE|DELIVERED|COMPLETED|CANCELLED&page=1&size=10 */
	@GetMapping
	public ApiResponse<PageResponse<AssignmentResponse>> myAssignments(@AuthenticationPrincipal LoginUser loginUser,
			@RequestParam(name = "filter", defaultValue = "ALL") String filter,
			@RequestParam(name = "page", defaultValue = "1") int page,
			@RequestParam(name = "size", defaultValue = "10") int size) {
		return ApiResponse.ok(assignmentService.getMyAssignments(loginUser.userId(), filter, page, size));
	}

	/** 진행 중인 운송 (배차 확정 · 출발 · 상차 완료) */
	@GetMapping("/current")
	public ApiResponse<List<AssignmentResponse>> current(@AuthenticationPrincipal LoginUser loginUser) {
		return ApiResponse.ok(assignmentService.getCurrent(loginUser.userId()));
	}

	@GetMapping("/{assignmentId}")
	public ApiResponse<AssignmentResponse> detail(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "assignmentId") Long assignmentId) {
		return ApiResponse.ok(assignmentService.getDetail(loginUser.userId(), assignmentId));
	}

	@PostMapping("/{assignmentId}/depart")
	public ApiResponse<AssignmentResponse> depart(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "assignmentId") Long assignmentId) {
		return ApiResponse.ok(tripService.depart(loginUser.userId(), assignmentId), "출발 처리되었습니다.");
	}

	/** 지점 목록 (순서대로, current = 지금 처리할 지점) */
	@GetMapping("/{assignmentId}/visits")
	public ApiResponse<List<VisitItem>> visits(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "assignmentId") Long assignmentId) {
		return ApiResponse.ok(tripService.getVisits(loginUser.userId(), assignmentId));
	}

	@PostMapping("/{assignmentId}/visits/{executionId}/arrive")
	public ApiResponse<List<VisitItem>> arrive(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "assignmentId") Long assignmentId,
			@PathVariable(name = "executionId") Long executionId) {
		return ApiResponse.ok(tripService.arrive(loginUser.userId(), assignmentId, executionId), "도착 처리되었습니다.");
	}

	/** 본문 { receiverName?, memo?, operations?: [{cargoItemId, operationType, weightKg, quantity}] } (비우면 계획 그대로) */
	@PostMapping("/{assignmentId}/visits/{executionId}/complete")
	public ApiResponse<AssignmentResponse> completeVisit(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "assignmentId") Long assignmentId,
			@PathVariable(name = "executionId") Long executionId,
			@Valid @RequestBody(required = false) VisitCompleteRequest request) {
		return ApiResponse.ok(tripService.completeVisit(loginUser.userId(), assignmentId, executionId, request),
				"지점 작업을 완료했습니다.");
	}

	/** 1차 버튼: 최초 상차지 도착 + 완료 (계획 수량 그대로) */
	@PostMapping("/{assignmentId}/pickup")
	public ApiResponse<AssignmentResponse> pickUp(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "assignmentId") Long assignmentId) {
		return ApiResponse.ok(tripService.pickUp(loginUser.userId(), assignmentId), "상차 완료 처리되었습니다.");
	}

	/** 1차 버튼: 최종 하차지 도착 + 완료 → DELIVERED. 본문 { receiverName } 필수. 화주가 완료 확인하면 COMPLETED */
	@PostMapping("/{assignmentId}/complete")
	public ApiResponse<AssignmentResponse> deliver(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "assignmentId") Long assignmentId,
			@Valid @RequestBody(required = false) VisitCompleteRequest request) {
		return ApiResponse.ok(tripService.deliver(loginUser.userId(), assignmentId, request),
				"하차 완료 처리되었습니다. 화주가 확인하면 운송이 완료됩니다.");
	}

	/** 출발 전 취소. 본문 { "reason": "..." } (사유 필수. 1차 화면처럼 본문이 없으면 기본 문구 → ReasonModal 은 P3) */
	@PostMapping("/{assignmentId}/cancel")
	public ApiResponse<AssignmentResponse> cancel(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "assignmentId") Long assignmentId,
			@Valid @RequestBody(required = false) ReasonRequest request) {
		return ApiResponse.ok(assignmentService.cancel(loginUser.userId(), assignmentId,
				ReasonRequest.orDefault(request, "기사가 출발 전 취소함")), "배차가 취소되었습니다.");
	}
}
