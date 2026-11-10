package com.bootcamp.backend.user.controller;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.AuthCookie;
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.user.dto.LoginResponse;
import com.bootcamp.backend.user.dto.LoginResult;
import com.bootcamp.backend.user.dto.MyInfoUpdateRequest;
import com.bootcamp.backend.user.dto.PasswordChangeRequest;
import com.bootcamp.backend.user.dto.UserResponse;
import com.bootcamp.backend.user.dto.WithdrawRequest;
import com.bootcamp.backend.user.service.UserService;
import com.bootcamp.backend.user.service.WithdrawalService;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/** 내 정보 (A) */
@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class UserController {

	private final UserService userService;
	private final WithdrawalService withdrawalService;
	private final AuthCookie authCookie;

	/**
	 * 내 정보. 화면은 앱이 뜰 때 이 응답으로 로그인 여부 · 역할(userType)을 정함 (C4, 쿠키에 회원 정보를 두지 않음).
	 * userType 은 역할 플래그(is_driver · is_requester)로 만든 화면 역할
	 */
	@GetMapping("/me")
	public ApiResponse<UserResponse> me(@AuthenticationPrincipal LoginUser loginUser) {
		return ApiResponse.ok(userService.getMe(loginUser.userId()));
	}

	/** 내 정보 수정 (이름 · 이메일 · 연락처, 4-3). 번호 · 이름이 바뀌면 본인인증 초기화 */
	@PatchMapping("/me")
	public ApiResponse<UserResponse> updateMe(@AuthenticationPrincipal LoginUser loginUser,
			@Valid @RequestBody MyInfoUpdateRequest request) {
		return ApiResponse.ok(userService.updateMe(loginUser.userId(), request), "내 정보가 수정되었습니다.");
	}

	/** 로그아웃 (S5 · C3): 토큰 버전을 올려 지금까지 받은 토큰을 모두 무효로 + 토큰 쿠키 삭제(Max-Age=0) */
	@PostMapping("/me/logout")
	public ApiResponse<Void> logout(@AuthenticationPrincipal LoginUser loginUser,
			HttpServletRequest httpRequest, HttpServletResponse httpResponse) {
		userService.logout(loginUser.userId());
		authCookie.clear(httpRequest, httpResponse);
		return ApiResponse.ok(null, "로그아웃되었습니다.");
	}

	/** 회원 탈퇴 (S6 · C3): 성공하면 이 계정의 모든 토큰이 무효 + 토큰 쿠키 삭제 → 화면은 처음 화면으로 */
	@PostMapping("/me/withdraw")
	public ApiResponse<Void> withdraw(@AuthenticationPrincipal LoginUser loginUser,
			@Valid @RequestBody WithdrawRequest request,
			HttpServletRequest httpRequest, HttpServletResponse httpResponse) {
		withdrawalService.withdraw(loginUser.userId(), request.password());
		authCookie.clear(httpRequest, httpResponse);
		return ApiResponse.ok(null, "탈퇴가 완료되었습니다. 그동안 이용해 주셔서 감사합니다.");
	}

	/** 비밀번호 변경 (S3 · C3): 다른 기기는 모두 로그아웃, 새 토큰 쿠키로 지금 화면은 로그인 유지 */
	@PatchMapping("/me/password")
	public ApiResponse<LoginResponse> changePassword(@AuthenticationPrincipal LoginUser loginUser,
			@Valid @RequestBody PasswordChangeRequest request,
			HttpServletRequest httpRequest, HttpServletResponse httpResponse) {
		LoginResult result = userService.changePassword(loginUser.userId(), request);
		authCookie.write(httpRequest, httpResponse, result.accessToken());
		return ApiResponse.ok(result.response(), "비밀번호가 변경되었습니다. 다른 기기에서는 다시 로그인해야 합니다.");
	}
}
