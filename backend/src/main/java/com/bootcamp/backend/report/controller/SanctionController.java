package com.bootcamp.backend.report.controller;

import java.util.List;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.report.dto.SanctionAppealRequest;
import com.bootcamp.backend.report.dto.SanctionItem;
import com.bootcamp.backend.report.service.SanctionAppealService;
import com.bootcamp.backend.report.service.SanctionService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/** 3차 C1 ③ 내 제재 보기 (정지 안내 · 내 제재 내역). 화주 · 기사만 (SecurityConfig: /api/sanctions/**) */
@RestController
@RequestMapping("/api/sanctions")
@RequiredArgsConstructor
public class SanctionController {

	private final SanctionService sanctionService;
	private final SanctionAppealService sanctionAppealService;

	/** 이의 제기 { text } — 제재 1건에 한 번 (10~1,000자). 남의 제재는 404 */
	@PostMapping("/{sanctionId}/appeal")
	public ApiResponse<SanctionItem> appeal(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "sanctionId") Long sanctionId, @Valid @RequestBody SanctionAppealRequest request) {
		return ApiResponse.ok(sanctionAppealService.appeal(loginUser.userId(), sanctionId, request.text()),
				"이의 제기가 접수되었습니다.");
	}

	/** 내가 받은 제재 (최근 것부터). active = 지금 효력이 있는가. 사유는 당사자에게 보여 주는 글 */
	@GetMapping("/me")
	public ApiResponse<List<SanctionItem>> mine(@AuthenticationPrincipal LoginUser loginUser) {
		return ApiResponse.ok(sanctionService.mine(loginUser.userId()));
	}
}
