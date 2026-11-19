package com.bootcamp.backend.report.controller;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.report.dto.AdminReportDetail;
import com.bootcamp.backend.report.dto.AdminReportListItem;
import com.bootcamp.backend.report.dto.ReportDismissRequest;
import com.bootcamp.backend.report.dto.ReportSanctionRequest;
import com.bootcamp.backend.report.service.AdminReportService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * 3차 C1 ② 관리자 신고 처리 (ADMIN 전용 — SecurityConfig 의 /api/admin/**).
 * 조회는 토큰의 역할만 보고, 신고를 바꾸는 POST 는 서비스가 DB 에서 관리자 표시를 한 번 더 확인함 (02 SD3 ③).
 */
@RestController
@RequestMapping("/api/admin/reports")
@RequiredArgsConstructor
public class AdminReportController {

	private final AdminReportService adminReportService;

	/** ?status=RECEIVED,IN_REVIEW&page=1&size=20 (status 비우면 전체, 오래된 것부터) */
	@GetMapping
	public ApiResponse<PageResponse<AdminReportListItem>> list(
			@RequestParam(name = "status", required = false) String status,
			@RequestParam(name = "page", defaultValue = "1") int page,
			@RequestParam(name = "size", defaultValue = "20") int size) {
		return ApiResponse.ok(adminReportService.list(status, page, size));
	}

	@GetMapping("/{reportId}")
	public ApiResponse<AdminReportDetail> detail(@PathVariable(name = "reportId") Long reportId) {
		return ApiResponse.ok(adminReportService.detail(reportId));
	}

	/** 접수 → 검토 중 */
	@PostMapping("/{reportId}/review")
	public ApiResponse<AdminReportDetail> review(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "reportId") Long reportId) {
		return ApiResponse.ok(adminReportService.startReview(loginUser.userId(), reportId), "검토를 시작했습니다.");
	}

	/** 본문 { memo } 필수 (기각 사유) */
	@PostMapping("/{reportId}/dismiss")
	public ApiResponse<AdminReportDetail> dismiss(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "reportId") Long reportId, @Valid @RequestBody ReportDismissRequest request) {
		return ApiResponse.ok(adminReportService.dismiss(loginUser.userId(), reportId, request.memo()), "신고를 기각했습니다.");
	}

	/** 본문 { sanctionType, reason, memo? }. 지금은 WARNING 만 */
	@PostMapping("/{reportId}/sanction")
	public ApiResponse<AdminReportDetail> sanction(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "reportId") Long reportId, @Valid @RequestBody ReportSanctionRequest request) {
		return ApiResponse.ok(adminReportService.sanction(loginUser.userId(), reportId, request), "제재를 기록했습니다.");
	}
}
