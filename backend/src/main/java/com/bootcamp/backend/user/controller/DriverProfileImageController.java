package com.bootcamp.backend.user.controller;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.user.dto.ProfileImageResponse;
import com.bootcamp.backend.user.service.DriverProfileImageService;

import lombok.RequiredArgsConstructor;

/**
 * 기사 프로필 사진 올리기 · 지우기 (3차 A1). 기사만 (SecurityConfig /api/drivers/** DRIVER).
 * 올리기: multipart/form-data, 칸 이름 file. JPG · PNG, 10MB 이하 → 512px JPEG 로 바꿔 저장. 이미 있으면 바꾸고 예전 파일 삭제
 */
@RestController
@RequestMapping("/api/drivers/me/profile-image")
@RequiredArgsConstructor
public class DriverProfileImageController {

	private final DriverProfileImageService driverProfileImageService;

	@PostMapping
	public ApiResponse<ProfileImageResponse> upload(@AuthenticationPrincipal LoginUser loginUser,
			@RequestParam(name = "file", required = false) MultipartFile file) {
		return ApiResponse.ok(driverProfileImageService.upload(loginUser.userId(), file), "프로필 사진을 저장했습니다.");
	}

	@DeleteMapping
	public ApiResponse<Void> delete(@AuthenticationPrincipal LoginUser loginUser) {
		driverProfileImageService.delete(loginUser.userId());
		return ApiResponse.ok(null, "프로필 사진을 지웠습니다.");
	}
}
