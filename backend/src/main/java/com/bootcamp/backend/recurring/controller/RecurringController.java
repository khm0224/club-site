package com.bootcamp.backend.recurring.controller;

import java.time.LocalDate;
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
import com.bootcamp.backend.recurring.service.RecurringGenerationService;
import com.bootcamp.backend.recurring.service.RecurringService;
import com.bootcamp.backend.recurring.service.RecurringSettings;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * P5-1 정기 배송 규칙 (화주 COMPANY 전용): 만들기 · 내 목록 · 수정 · 일시 중지 · 다시 시작 · 종료.
 * 만들기 · 수정 · 다시 시작은 저장이 끝난 뒤 그 규칙의 오늘 ~ 3일 뒤 요청을 바로 만듦 (P5-2, 새벽까지 기다리지 않게).
 * 저장 트랜잭션과 따로 실행해서, 생성이 실패해도 규칙 저장은 성공으로 남음
 */
@RestController
@RequestMapping("/api/recurring")
@RequiredArgsConstructor
public class RecurringController {

	private final RecurringService recurringService;
	private final RecurringGenerationService generationService;
	private final RecurringSettings settings;

	@GetMapping
	public ApiResponse<List<RecurringResponse>> list(@AuthenticationPrincipal LoginUser loginUser) {
		return ApiResponse.ok(recurringService.list(loginUser.userId()));
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResponse<RecurringResponse> create(@AuthenticationPrincipal LoginUser loginUser,
			@Valid @RequestBody RecurringCreateRequest request) {
		RecurringResponse rule = recurringService.create(loginUser.userId(), request);
		return ApiResponse.ok(rule, "정기 배송을 만들었습니다." + instantRuns(rule.recurringId(), true));
	}

	/** 앞으로 만들 회차의 조건을 통째로 바꿈 */
	@PatchMapping("/{recurringId}")
	public ApiResponse<RecurringResponse> update(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "recurringId") Long recurringId, @Valid @RequestBody RecurringUpdateRequest request) {
		RecurringResponse rule = recurringService.update(loginUser.userId(), recurringId, request);
		return ApiResponse.ok(rule, "수정했습니다." + instantRuns(rule.recurringId(), false));
	}

	@PostMapping("/{recurringId}/pause")
	public ApiResponse<RecurringResponse> pause(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "recurringId") Long recurringId) {
		return ApiResponse.ok(recurringService.pause(loginUser.userId(), recurringId), "일시 중지했습니다.");
	}

	@PostMapping("/{recurringId}/resume")
	public ApiResponse<RecurringResponse> resume(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "recurringId") Long recurringId) {
		RecurringResponse rule = recurringService.resume(loginUser.userId(), recurringId);
		return ApiResponse.ok(rule, "다시 시작했습니다." + instantRuns(rule.recurringId(), false));
	}

	/** 종료는 되돌릴 수 없음 */
	@PostMapping("/{recurringId}/end")
	public ApiResponse<RecurringResponse> end(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "recurringId") Long recurringId) {
		return ApiResponse.ok(recurringService.end(loginUser.userId(), recurringId), "종료했습니다.");
	}

	/**
	 * 저장이 끝난 규칙의 오늘 ~ 3일 뒤 요청을 바로 만들고 안내 문구를 돌려줌. 만든 게 없으면 explainEmpty 일 때만 이유를 알림
	 */
	private String instantRuns(Long recurringId, boolean explainEmpty) {
		if (!settings.isGenerateOnChange()) {
			return "";
		}
		RecurringGenerationService.Result r = generationService.generateForRule(recurringId, LocalDate.now());
		if (r.created() > 0) {
			return " 오늘부터 3일 안에 해당하는 " + r.created() + "일 치 요청을 바로 만들었습니다.";
		}
		if (r.failed() > 0) {
			return " 요청을 바로 만드는 중 일부가 실패해 새벽에 다시 시도합니다.";
		}
		return explainEmpty ? " 3일 안에 해당하는 날이 없어서 요청은 새벽에 자동으로 만들어집니다." : "";
	}
}
