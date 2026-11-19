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
import com.bootcamp.backend.report.dto.AdminSanctionItem;
import com.bootcamp.backend.report.dto.AppealReplyRequest;
import com.bootcamp.backend.report.dto.DirectSanctionRequest;
import com.bootcamp.backend.report.dto.SanctionRevokeRequest;
import com.bootcamp.backend.report.service.AdminReportService;
import com.bootcamp.backend.report.service.AdminSanctionService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/** 3차 C1 ③ 관리자 제재 관리 (ADMIN 전용 — SecurityConfig 의 /api/admin/**). 취소는 서비스가 DB 에서 관리자 표시를 한 번 더 확인 */
@RestController
@RequestMapping("/api/admin/sanctions")
@RequiredArgsConstructor
public class AdminSanctionController {

	private final AdminSanctionService adminSanctionService;
	private final AdminReportService adminReportService;

	/** ?activeOnly=true | appealPending=true &page=1&size=20 (지금 효력이 있는 것만 / 답하지 않은 이의 제기만, 아니면 전체 최근 것부터) */
	@GetMapping
	public ApiResponse<PageResponse<AdminSanctionItem>> list(
			@RequestParam(name = "activeOnly", defaultValue = "false") boolean activeOnly,
			@RequestParam(name = "appealPending", defaultValue = "false") boolean appealPending,
			@RequestParam(name = "page", defaultValue = "1") int page,
			@RequestParam(name = "size", defaultValue = "20") int size) {
		return ApiResponse.ok(adminSanctionService.list(activeOnly, appealPending, page, size));
	}

	/** 본문 { email, sanctionType, reason, days? } — 신고 없이 회원에게 바로 제재 (이메일로 찾음). 규칙은 신고 제재와 같음 */
	@PostMapping
	public ApiResponse<AdminSanctionItem> sanctionUser(@AuthenticationPrincipal LoginUser loginUser,
			@Valid @RequestBody DirectSanctionRequest request) {
		return ApiResponse.ok(adminReportService.sanctionUser(loginUser.userId(), request), "제재했습니다.");
	}

	/** 본문 { decision: UPHOLD | REVOKE, reply } — 이의 제기에 답 (한 번). REVOKE 면 제재도 취소 */
	@PostMapping("/{sanctionId}/appeal-reply")
	public ApiResponse<AdminSanctionItem> replyToAppeal(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "sanctionId") Long sanctionId, @Valid @RequestBody AppealReplyRequest request) {
		return ApiResponse.ok(adminSanctionService.replyToAppeal(loginUser.userId(), sanctionId, request.decision(),
				request.reply()), "이의 제기에 답했습니다.");
	}

	/** 본문 { reason } 필수 (취소 사유) */
	@PostMapping("/{sanctionId}/revoke")
	public ApiResponse<AdminSanctionItem> revoke(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "sanctionId") Long sanctionId, @Valid @RequestBody SanctionRevokeRequest request) {
		return ApiResponse.ok(adminSanctionService.revoke(loginUser.userId(), sanctionId, request.reason()),
				"제재를 취소했습니다.");
	}
}
