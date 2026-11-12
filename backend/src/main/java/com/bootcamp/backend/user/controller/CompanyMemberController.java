package com.bootcamp.backend.user.controller;

import java.util.List;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.user.dto.CompanyMemberResponse;
import com.bootcamp.backend.user.dto.MemberRejectRequest;
import com.bootcamp.backend.user.service.CompanyMemberService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/** P3-8 운송사 ADMIN 의 소속 기사 승인 · 거절. 회사 화주(COMPANY) 계정 중 회사 ADMIN 역할만 (서비스에서 확인) */
@RestController
@RequestMapping("/api/companies/me/members")
@RequiredArgsConstructor
public class CompanyMemberController {

	private final CompanyMemberService companyMemberService;

	/** 소속 기사 목록. status 기본 PENDING (승인 대기) */
	@GetMapping
	public ApiResponse<List<CompanyMemberResponse>> list(@AuthenticationPrincipal LoginUser loginUser,
			@RequestParam(name = "status", required = false) String status) {
		return ApiResponse.ok(companyMemberService.list(loginUser.userId(), status));
	}

	@PostMapping("/{companyMemberId}/approve")
	public ApiResponse<CompanyMemberResponse> approve(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "companyMemberId") Long companyMemberId) {
		return ApiResponse.ok(companyMemberService.approve(loginUser.userId(), companyMemberId), "승인했습니다.");
	}

	@PostMapping("/{companyMemberId}/reject")
	public ApiResponse<CompanyMemberResponse> reject(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "companyMemberId") Long companyMemberId,
			@Valid @RequestBody MemberRejectRequest request) {
		return ApiResponse.ok(companyMemberService.reject(loginUser.userId(), companyMemberId, request.reason()),
				"거절했습니다.");
	}
}
