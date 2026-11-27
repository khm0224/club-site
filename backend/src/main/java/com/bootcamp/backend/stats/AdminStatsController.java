package com.bootcamp.backend.stats;

import java.util.Map;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.report.service.AdminGuard;

import lombok.RequiredArgsConstructor;

/** 관리자 통계: GET /api/admin/stats?days=7|30|90 (기본 30) */
@RestController
@RequestMapping("/api/admin/stats")
@RequiredArgsConstructor
public class AdminStatsController {

	private final AdminStatsService statsService;
	private final AdminGuard adminGuard;

	@GetMapping
	public ApiResponse<Map<String, Object>> stats(@AuthenticationPrincipal LoginUser loginUser,
			@RequestParam(name = "days", defaultValue = "30") int days) {
		adminGuard.requireAdmin(loginUser.userId());
		return ApiResponse.ok(statsService.stats(days));
	}
}
