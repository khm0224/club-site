package com.bootcamp.backend.report.controller;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.report.dto.ReportItem;
import com.bootcamp.backend.report.dto.ReportRequest;
import com.bootcamp.backend.report.service.ReportService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * 3차 C1 ① 신고 접수. 화주 · 기사만 (SecurityConfig: /api/reports/** = COMPANY · DRIVER).
 * 관리자 목록 · 처리 API 는 /api/admin/reports (다음 단계)
 */
@RestController
@RequestMapping("/api/reports")
@RequiredArgsConstructor
public class ReportController {

	private final ReportService reportService;

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResponse<ReportItem> create(@AuthenticationPrincipal LoginUser loginUser,
			@Valid @RequestBody ReportRequest request) {
		return ApiResponse.ok(reportService.create(loginUser.userId(), request), "신고가 접수되었습니다.");
	}

	/** 내가 낸 신고 (신고당한 사람은 이 목록으로 자기가 받은 신고를 볼 수 없음) */
	@GetMapping("/me")
	public ApiResponse<List<ReportItem>> mine(@AuthenticationPrincipal LoginUser loginUser) {
		return ApiResponse.ok(reportService.mine(loginUser.userId()));
	}
}
