package com.bootcamp.backend.notification.controller;

import java.util.Map;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.notification.dto.NotificationResponse;
import com.bootcamp.backend.notification.service.NotificationInboxService;

import lombok.RequiredArgsConstructor;

/** 알림함 (P6-2, D). 로그인한 누구나 자기 알림만 (SecurityConfig anyRequest().authenticated()) */
@RestController
@RequestMapping("/api/notifications")
@RequiredArgsConstructor
public class NotificationController {

	private final NotificationInboxService inboxService;

	/** 내 알림 ?unreadOnly=false&page=1&size=10 (최신순) */
	@GetMapping
	public ApiResponse<PageResponse<NotificationResponse>> list(@AuthenticationPrincipal LoginUser loginUser,
			@RequestParam(name = "unreadOnly", defaultValue = "false") boolean unreadOnly,
			@RequestParam(name = "page", defaultValue = "1") int page,
			@RequestParam(name = "size", defaultValue = "10") int size) {
		return ApiResponse.ok(inboxService.getMine(loginUser.userId(), unreadOnly, page, size));
	}

	/** 헤더 벨의 안 읽은 수 */
	@GetMapping("/unread-count")
	public ApiResponse<Map<String, Long>> unreadCount(@AuthenticationPrincipal LoginUser loginUser) {
		return ApiResponse.ok(Map.of("count", inboxService.countUnread(loginUser.userId())));
	}

	@PostMapping("/{notificationId}/read")
	public ApiResponse<NotificationResponse> read(@AuthenticationPrincipal LoginUser loginUser,
			@PathVariable(name = "notificationId") Long notificationId) {
		return ApiResponse.ok(inboxService.markRead(loginUser.userId(), notificationId));
	}

	@PostMapping("/read-all")
	public ApiResponse<Map<String, Integer>> readAll(@AuthenticationPrincipal LoginUser loginUser) {
		return ApiResponse.ok(Map.of("count", inboxService.markAllRead(loginUser.userId())), "모두 읽음 처리했습니다.");
	}
}
