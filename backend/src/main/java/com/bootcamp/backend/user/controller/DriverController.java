package com.bootcamp.backend.user.controller;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.user.dto.DrivableRequest;
import com.bootcamp.backend.user.service.UserService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/** 기사 본인 설정 (DRIVER 전용) */
@RestController
@RequestMapping("/api/drivers")
@RequiredArgsConstructor
public class DriverController {

	private final UserService userService;

	/** 배차 가능 on/off. false 면 요청을 수락할 수 없습니다. */
	@PatchMapping("/me/drivable")
	public ApiResponse<Void> changeDrivable(@AuthenticationPrincipal LoginUser loginUser,
			@Valid @RequestBody DrivableRequest request) {
		userService.changeDrivable(loginUser.userId(), request.getDrivable());
		return ApiResponse.ok(null, "변경되었습니다.");
	}
}
