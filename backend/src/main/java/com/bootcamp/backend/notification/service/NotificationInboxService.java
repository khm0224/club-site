package com.bootcamp.backend.notification.service;

import java.time.LocalDateTime;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.notification.dto.NotificationResponse;
import com.bootcamp.backend.notification.entity.Notification;
import com.bootcamp.backend.notification.repository.NotificationRepository;

import lombok.RequiredArgsConstructor;

/**
 * 알림함 (2차_내용 P6-2, 수정_단순 4-2 B4): 내 알림 목록 · 안 읽은 수 · 읽음 처리.
 * 알림을 "보내는" 쪽은 NotificationService.send (P0) 그대로.
 */
@Service
@Transactional
@RequiredArgsConstructor
public class NotificationInboxService {

	private final NotificationRepository notificationRepository;

	/** 최신순. unreadOnly = true 면 안 읽은 것만. page 는 1부터 */
	@Transactional(readOnly = true)
	public PageResponse<NotificationResponse> getMine(Long userId, boolean unreadOnly, int page, int size) {
		Pageable pageable = PageRequest.of(Math.max(page, 1) - 1, Math.clamp(size, 1, 50),
				Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("notificationId")));
		var result = unreadOnly
				? notificationRepository.findByUser_UserIdAndReadAtIsNull(userId, pageable)
				: notificationRepository.findByUser_UserId(userId, pageable);
		return PageResponse.of(result, NotificationResponse::from);
	}

	@Transactional(readOnly = true)
	public long countUnread(Long userId) {
		return notificationRepository.countByUser_UserIdAndReadAtIsNull(userId);
	}

	/** 하나 읽음. 없으면 404, 남의 알림이면 403. 이미 읽었으면 그대로 (읽은 시각 유지) */
	public NotificationResponse markRead(Long userId, Long notificationId) {
		Notification n = notificationRepository.findById(notificationId)
				.orElseThrow(() -> BusinessException.notFound("알림을 찾을 수 없습니다."));
		if (!n.getUser().getUserId().equals(userId)) {
			throw BusinessException.forbidden("내 알림만 읽음 처리할 수 있습니다.");
		}
		n.markRead();
		return NotificationResponse.from(n);
	}

	/** 모두 읽음. 이번에 읽음으로 바뀐 개수를 돌려줌 */
	public int markAllRead(Long userId) {
		return notificationRepository.markAllRead(userId, LocalDateTime.now());
	}
}
