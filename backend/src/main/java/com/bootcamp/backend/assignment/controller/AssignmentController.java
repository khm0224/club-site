package com.bootcamp.backend.assignment.controller;

import java.util.List;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.assignment.dto.DispatchResponse;
import com.bootcamp.backend.assignment.service.AssignmentService;
import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.common.security.LoginUser;

import lombok.RequiredArgsConstructor;

/** 운송 진행 · 내역 (D, DRIVER 전용) */
@RestController
@RequestMapping("/api/assignments")
@RequiredArgsConstructor
public class AssignmentController {

	private final AssignmentService assignmentService;

	/** 내 운송 내역 ?filter=ALL|ACTIVE|COMPLETED|CANCELED&page=1&size=10 */
	@GetMapping
	public ApiResponse<PageResponse<DispatchResponse>> myDispatches(@AuthenticationPrincipal LoginUser loginUser,
			@RequestParam(name = "filter", defaultValue = "ALL") String filter,
			@RequestParam(name = "page", defaultValue = "1") int page,
			@RequestParam(name = "size", defaultValue = "10") int size) {
		return ApiResponse.ok(assignmentService.getMyDispatches(loginUser.userId(), filter, page, size));
	}

	/** 진행 중인 운송 (배차 완료 · 출발 · 상차 완료) */
	@GetMapping("/current")
	public ApiResponse<List<DispatchResponse>> current(@AuthenticationPrincipal LoginUser loginUser) {
		return ApiResponse.ok(assignmentService.getCurrent(loginUser.userId()));
	}

	@GetMapping("/{dispatchId}")
	public ApiResponse<DispatchResponse> detail(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "dispatchId") Long dispatchId) {
		return ApiResponse.ok(assignmentService.getDetail(loginUser.userId(), dispatchId));
	}

	@PostMapping("/{dispatchId}/depart")
	public ApiResponse<DispatchResponse> depart(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "dispatchId") Long dispatchId) {
		return ApiResponse.ok(assignmentService.depart(loginUser.userId(), dispatchId), "출발 처리되었습니다.");
	}

	@PostMapping("/{dispatchId}/pickup")
	public ApiResponse<DispatchResponse> pickUp(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "dispatchId") Long dispatchId) {
		return ApiResponse.ok(assignmentService.pickUp(loginUser.userId(), dispatchId), "상차 완료 처리되었습니다.");
	}

	@PostMapping("/{dispatchId}/complete")
	public ApiResponse<DispatchResponse> complete(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "dispatchId") Long dispatchId) {
		return ApiResponse.ok(assignmentService.complete(loginUser.userId(), dispatchId), "운송이 완료되었습니다.");
	}

	@PostMapping("/{dispatchId}/cancel")
	public ApiResponse<DispatchResponse> cancel(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "dispatchId") Long dispatchId) {
		return ApiResponse.ok(assignmentService.cancel(loginUser.userId(), dispatchId), "배차가 취소되었습니다.");
	}
}
