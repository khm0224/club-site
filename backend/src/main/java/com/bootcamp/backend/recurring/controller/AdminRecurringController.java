package com.bootcamp.backend.recurring.controller;

import java.time.LocalDate;
import java.time.ZoneId;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.recurring.service.RecurringGenerationService;

import lombok.RequiredArgsConstructor;

/** P5-2 관리자(ADMIN)가 정기 배송 자동 생성을 바로 돌려 봄 (새벽 스케줄러를 기다리지 않고 확인 · 빠진 날 채우기) */
@RestController
@RequestMapping("/api/admin/recurring")
@RequiredArgsConstructor
public class AdminRecurringController {

	private final RecurringGenerationService generationService;

	/** date 를 주면 그 날짜 하나, 안 주면 내일 ~ 3일 뒤 전부. 이미 만든 회차는 건너뜀 (여러 번 눌러도 안전) */
	@PostMapping("/generate")
	public ApiResponse<RecurringGenerationService.Result> generate(
			@RequestParam(name = "date", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
		RecurringGenerationService.Result result = date == null
				? generationService.generateUpcoming(LocalDate.now(ZoneId.of("Asia/Seoul")))
				: generationService.generate(date);
		return ApiResponse.ok(result);
	}
}
