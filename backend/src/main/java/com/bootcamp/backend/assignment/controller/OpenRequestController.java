package com.bootcamp.backend.assignment.controller;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.assignment.dto.OpenShipmentDetail;
import com.bootcamp.backend.assignment.service.AcceptService;
import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.assignment.dto.OpenShipmentListItem;

import lombok.RequiredArgsConstructor;

/** 기사: 공개 요청 목록 · 상세 (DRIVER 전용). 지원은 ApplicationController, 배차 수락 · 거절은 AssignmentDecisionController */
@RestController
@RequestMapping("/api/requests")
@RequiredArgsConstructor
public class OpenRequestController {

	private final AcceptService acceptService;

	/** ?sort=latest|fare|pickup|waiting|waiting-random&page=1&size=12 (waiting: 별도 상단 영역) */
	@GetMapping("/open")
	public ApiResponse<PageResponse<OpenShipmentListItem>> openList(@AuthenticationPrincipal LoginUser loginUser,
			@RequestParam(name = "sort", defaultValue = "latest") String sort,
			@RequestParam(name = "page", defaultValue = "1") int page,
			@RequestParam(name = "size", defaultValue = "12") int size) {
		return ApiResponse.ok(acceptService.getOpenList(loginUser.userId(), sort, page, size));
	}

	@GetMapping("/open/{shipmentId}")
	public ApiResponse<OpenShipmentDetail> openDetail(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "shipmentId") Long shipmentId) {
		return ApiResponse.ok(acceptService.getOpenDetail(loginUser.userId(), shipmentId));
	}
}
