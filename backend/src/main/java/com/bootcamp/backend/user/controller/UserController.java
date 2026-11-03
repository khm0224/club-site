package com.bootcamp.backend.user.controller;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.user.dto.UserResponse;
import com.bootcamp.backend.user.service.UserService;

import lombok.RequiredArgsConstructor;

/** 내 정보 (A) */
@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class UserController {

	private final UserService userService;

	@GetMapping("/me")
	public ApiResponse<UserResponse> me(@AuthenticationPrincipal LoginUser loginUser) {
		return ApiResponse.ok(userService.getMe(loginUser.userId()));
	}
}
