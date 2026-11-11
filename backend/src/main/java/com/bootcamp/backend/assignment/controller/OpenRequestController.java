package com.bootcamp.backend.assignment.controller;

import java.util.Map;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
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

/** 기사: 공개 요청 목록 · 상세 · 수락 (DRIVER 전용). 수락은 P3 가 지원 · 선정으로 대체 */
@RestController
@RequestMapping("/api/requests")
@RequiredArgsConstructor
public class OpenRequestController {

	private final AcceptService acceptService;

	/** ?sort=latest|fare|pickup&page=1&size=12 */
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

	@PostMapping("/{shipmentId}/accept")
	public ApiResponse<Map<String, Long>> accept(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "shipmentId") Long shipmentId) {
		return ApiResponse.ok(Map.of("shipmentAssignmentId", acceptService.accept(loginUser.userId(), shipmentId)),
				"요청을 수락했습니다.");
	}
}
