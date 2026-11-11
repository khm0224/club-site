package com.bootcamp.backend.user.controller;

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
import com.bootcamp.backend.user.dto.BlockRequest;
import com.bootcamp.backend.user.dto.BlockResponse;
import com.bootcamp.backend.user.service.UserBlockService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/** 차단 (P6-4, D). 로그인한 누구나 (SecurityConfig anyRequest().authenticated()). 차단한 사람 = 로그인 사용자 */
@RestController
@RequestMapping("/api/blocks")
@RequiredArgsConstructor
public class BlockController {

	private final UserBlockService userBlockService;

	/** 내가 차단한 회원 목록 */
	@GetMapping
	public ApiResponse<List<BlockResponse>> mine(@AuthenticationPrincipal LoginUser loginUser) {
		return ApiResponse.ok(userBlockService.getMine(loginUser.userId()));
	}

	/** 차단하기 { userId, reason? } */
	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResponse<BlockResponse> block(@AuthenticationPrincipal LoginUser loginUser,
			@Valid @RequestBody BlockRequest request) {
		return ApiResponse.ok(userBlockService.block(loginUser.userId(), request), "차단했습니다.");
	}

	/** 차단 풀기 (행은 지우지 않고 released_at 기록) */
	@DeleteMapping("/{userId}")
	public ApiResponse<Void> release(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "userId") Long userId) {
		userBlockService.release(loginUser.userId(), userId);
		return ApiResponse.ok(null, "차단을 풀었습니다.");
	}
}
