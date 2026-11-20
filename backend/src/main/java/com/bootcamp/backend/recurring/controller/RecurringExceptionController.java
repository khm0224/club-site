package com.bootcamp.backend.recurring.controller;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.recurring.dto.RecurringExceptionRequest;
import com.bootcamp.backend.recurring.dto.RecurringExceptionResponse;
import com.bootcamp.backend.recurring.service.RecurringExceptionService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/** P5-3 정기 배송 날짜 예외 (화주 COMPANY 전용, 내가 만든 규칙만): 목록 · 등록 · 삭제 */
@RestController
@RequestMapping("/api/recurring/{recurringId}/exceptions")
@RequiredArgsConstructor
public class RecurringExceptionController {

	private final RecurringExceptionService exceptionService;
	private final com.bootcamp.backend.recurring.service.RecurringGenerationService generationService;
	private final com.bootcamp.backend.recurring.service.RecurringSettings settings;

	@GetMapping
	public ApiResponse<List<RecurringExceptionResponse>> list(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "recurringId") Long recurringId) {
		return ApiResponse.ok(exceptionService.list(loginUser.userId(), recurringId));
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResponse<RecurringExceptionResponse> create(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "recurringId") Long recurringId, @Valid @RequestBody RecurringExceptionRequest request) {
		RecurringExceptionResponse saved = exceptionService.create(loginUser.userId(), recurringId, request);
		// 추가 운행 · 바꿔서 운행이 오늘 ~ 3일 안이면 새벽을 기다리지 않고 바로 요청을 만듦 (이미 있는 날은 건너뜀)
		String message = "날짜 예외를 정했습니다.";
		if (settings.isGenerateOnChange() && request.exceptionType() != com.bootcamp.backend.recurring.entity.RecurringExceptionType.SKIP) {
			var made = generationService.generateForRule(recurringId, java.time.LocalDate.now());
			if (made.created() > 0) {
				message += " 3일 안에 해당하는 날이라 그날 요청을 바로 만들었습니다.";
			}
		}
		return ApiResponse.ok(saved, message);
	}

	@DeleteMapping("/{exceptionId}")
	public ApiResponse<Void> delete(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "recurringId") Long recurringId, @PathVariable(name = "exceptionId") Long exceptionId) {
		exceptionService.delete(loginUser.userId(), recurringId, exceptionId);
		return ApiResponse.ok(null, "예외를 지웠습니다.");
	}
}
