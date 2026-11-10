package com.bootcamp.backend.recurring.controller;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.recurring.dto.RecurringCreateRequest;
import com.bootcamp.backend.recurring.dto.RecurringResponse;
import com.bootcamp.backend.recurring.dto.RecurringUpdateRequest;
import com.bootcamp.backend.recurring.service.RecurringService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/** P5-1 정기 배송 규칙 (화주 COMPANY 전용): 만들기 · 내 목록 · 수정 · 일시 중지 · 다시 시작 · 종료 */
@RestController
@RequestMapping("/api/recurring")
@RequiredArgsConstructor
public class RecurringController {

	private final RecurringService recurringService;

	@GetMapping
	public ApiResponse<List<RecurringResponse>> list(@AuthenticationPrincipal LoginUser loginUser) {
		return ApiResponse.ok(recurringService.list(loginUser.userId()));
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResponse<RecurringResponse> create(@AuthenticationPrincipal LoginUser loginUser,
			@Valid @RequestBody RecurringCreateRequest request) {
		return ApiResponse.ok(recurringService.create(loginUser.userId(), request), "정기 배송을 만들었습니다.");
	}

	/** 앞으로 만들 회차의 조건을 통째로 바꿈 */
	@PatchMapping("/{recurringId}")
	public ApiResponse<RecurringResponse> update(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "recurringId") Long recurringId, @Valid @RequestBody RecurringUpdateRequest request) {
		return ApiResponse.ok(recurringService.update(loginUser.userId(), recurringId, request), "수정했습니다.");
	}

	@PostMapping("/{recurringId}/pause")
	public ApiResponse<RecurringResponse> pause(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "recurringId") Long recurringId) {
		return ApiResponse.ok(recurringService.pause(loginUser.userId(), recurringId), "일시 중지했습니다.");
	}

	@PostMapping("/{recurringId}/resume")
	public ApiResponse<RecurringResponse> resume(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "recurringId") Long recurringId) {
		return ApiResponse.ok(recurringService.resume(loginUser.userId(), recurringId), "다시 시작했습니다.");
	}

	/** 종료는 되돌릴 수 없음 */
	@PostMapping("/{recurringId}/end")
	public ApiResponse<RecurringResponse> end(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "recurringId") Long recurringId) {
		return ApiResponse.ok(recurringService.end(loginUser.userId(), recurringId), "종료했습니다.");
	}
}
