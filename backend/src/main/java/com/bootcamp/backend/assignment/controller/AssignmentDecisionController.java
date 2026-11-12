package com.bootcamp.backend.assignment.controller;

import java.util.List;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.assignment.dto.AssignmentResponse;
import com.bootcamp.backend.assignment.dto.PendingAssignmentItem;
import com.bootcamp.backend.assignment.dto.RejectRequest;
import com.bootcamp.backend.assignment.service.AssignmentDecisionService;
import com.bootcamp.backend.common.dto.ReasonRequest;
import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.LoginUser;

import lombok.RequiredArgsConstructor;

/**
 * 기사: 수락 대기(PENDING) 배차의 수락 · 거절 · 목록 (P3-5) + 출발 전 취소 (P3-6a)
 * (DRIVER 전용 — SecurityConfig 의 /api/assignments/**).
 * 운행 진행 · 내역은 AssignmentController (D). GET /pending 은 글자 그대로인 경로라 D 의 GET /{assignmentId} 보다 먼저 맞음.
 */
@RestController
@RequestMapping("/api/assignments")
@RequiredArgsConstructor
public class AssignmentDecisionController {

	private final AssignmentDecisionService decisionService;

	/** 내 수락 대기 배차 (배정 오래된 순), 각 줄에 source = APPLICATION | DIRECT */
	@GetMapping("/pending")
	public ApiResponse<List<PendingAssignmentItem>> pending(@AuthenticationPrincipal LoginUser loginUser) {
		return ApiResponse.ok(decisionService.getPending(loginUser.userId()));
	}

	@PostMapping("/{assignmentId}/accept")
	public ApiResponse<AssignmentResponse> accept(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "assignmentId") Long assignmentId) {
		return ApiResponse.ok(decisionService.accept(loginUser.userId(), assignmentId), "배차를 수락했습니다.");
	}

	/** 본문 { reason } (필수, 500자까지) */
	@PostMapping("/{assignmentId}/reject")
	public ApiResponse<AssignmentResponse> reject(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "assignmentId") Long assignmentId,
			@RequestBody(required = false) RejectRequest request) {
		return ApiResponse.ok(decisionService.reject(loginUser.userId(), assignmentId,
				request == null ? null : request.reason()), "배차를 거절했습니다.");
	}

	/**
	 * P3-6a 출발 전 취소 (ACCEPTED 만). 본문 { reason } (500자까지).
	 * TODO(P3-6b): ReasonModal 화면이 나오면 사유 필수로 (지금은 진행 중 화면이 본문 없이 부름 → 기본 문구, 1차 호환).
	 * @Valid 를 안 붙임: ReasonRequest 의 1000자 검사 대신 서비스의 500자 검사 하나만
	 */
	@PostMapping("/{assignmentId}/cancel")
	public ApiResponse<AssignmentResponse> cancel(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "assignmentId") Long assignmentId,
			@RequestBody(required = false) ReasonRequest request) {
		return ApiResponse.ok(decisionService.cancelByDriver(loginUser.userId(), assignmentId,
				ReasonRequest.orDefault(request, "기사가 출발 전 취소함")), "배차가 취소되었습니다.");
	}
}
