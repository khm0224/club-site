package com.bootcamp.backend.recurring.controller;

import java.util.List;
import java.util.Map;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.assignment.service.AcceptService;
import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.recurring.dto.RecurringOfferResponse;
import com.bootcamp.backend.recurring.entity.RecurringShipmentOffer;
import com.bootcamp.backend.recurring.service.RecurringOfferService;

import lombok.RequiredArgsConstructor;

/**
 * P5-4 기사(DRIVER)가 받은 정기 운송 우선 제안: 내 제안 · 수락 · 거절.
 * 수락은 기존 수락 흐름(AcceptService.accept)으로 배차(ACCEPTED)를 만들고, 그 안에서 제안이 수락으로 닫힘
 */
@RestController
@RequestMapping("/api/offers")
@RequiredArgsConstructor
public class DriverOfferController {

	private final RecurringOfferService offerService;
	private final AcceptService acceptService;

	/** 내가 응답할 수 있는 제안 (대기 중 · 기한 전), 기한이 가까운 순 */
	@GetMapping("/me")
	public ApiResponse<List<RecurringOfferResponse>> mine(@AuthenticationPrincipal LoginUser loginUser) {
		return ApiResponse.ok(offerService.myOffers(loginUser.userId()));
	}

	/** 수락 → 배차 확정. 응답의 shipmentAssignmentId 로 진행 화면 이동 */
	@PostMapping("/{offerId}/accept")
	public ApiResponse<Map<String, Long>> accept(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "offerId") Long offerId) {
		RecurringShipmentOffer offer = offerService.requireMyOpenOffer(loginUser.userId(), offerId);
		Long assignmentId = acceptService.accept(loginUser.userId(), offer.getShipment().getShipmentId());
		return ApiResponse.ok(Map.of("shipmentAssignmentId", assignmentId), "수락했습니다.");
	}

	/** 거절 → 요청이 일반 공개 목록에 나타남 */
	@PostMapping("/{offerId}/reject")
	public ApiResponse<Void> reject(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "offerId") Long offerId) {
		offerService.reject(loginUser.userId(), offerId);
		return ApiResponse.ok(null, "거절했습니다.");
	}
}
