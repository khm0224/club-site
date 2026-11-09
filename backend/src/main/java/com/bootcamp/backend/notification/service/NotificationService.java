package com.bootcamp.backend.notification.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.notification.entity.Notification;
import com.bootcamp.backend.notification.entity.NotificationType;
import com.bootcamp.backend.notification.repository.NotificationRepository;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.user.repository.UserRepository;

import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;

/**
 * 알림 보내기 도구 (2차_내용 P0-6, 4-2 B4). 다른 파트는 이 메서드만 호출합니다.
 * 부르는 쪽 트랜잭션에 함께 들어감 → 상태 변경이 롤백되면 알림도 남지 않음.
 *
 * <pre>
 * notificationService.send(ownerUserId, NotificationType.APPLICATION_RECEIVED,
 *         "새 지원이 도착했습니다", "김지입 기사님이 지원했습니다.", shipmentId);
 * </pre>
 */
@Service
@RequiredArgsConstructor
public class NotificationService {

	private static final int TITLE_MAX = 100;

	private final NotificationRepository notificationRepository;
	private final UserRepository userRepository;
	private final EntityManager entityManager;

	/** shipmentId 는 관련 요청이 없으면 null. 제목 · 내용 빈 값 불가 (chk_notification_text), 제목은 100자까지 */
	@Transactional
	public void send(Long userId, NotificationType type, String title, String body, Long shipmentId) {
		if (title == null || title.isBlank() || body == null || body.isBlank()) {
			throw new IllegalArgumentException("알림 제목 · 내용은 비울 수 없습니다.");
		}
		String t = title.trim();
		Shipment shipment = shipmentId == null ? null : entityManager.getReference(Shipment.class, shipmentId);
		notificationRepository.save(Notification.of(userRepository.getReferenceById(userId), type,
				t.length() <= TITLE_MAX ? t : t.substring(0, TITLE_MAX), body.trim(), shipment));
	}
}
