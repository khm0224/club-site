package com.bootcamp.backend.notification.dto;

import java.time.LocalDateTime;

import com.bootcamp.backend.notification.entity.Notification;
import com.bootcamp.backend.notification.entity.NotificationType;

/** 알림 1건 (알림함 목록 · 읽음 처리 응답). shipmentId 가 있으면 화면이 그 요청으로 이동 */
public record NotificationResponse(
		Long notificationId,
		NotificationType type,
		String title,
		String body,
		Long shipmentId,
		boolean read,
		LocalDateTime readAt,
		LocalDateTime createdAt) {

	public static NotificationResponse from(Notification n) {
		return new NotificationResponse(
				n.getNotificationId(),
				n.getType(),
				n.getTitle(),
				n.getBody(),
				n.getShipment() == null ? null : n.getShipment().getShipmentId(),
				n.isRead(),
				n.getReadAt(),
				n.getCreatedAt());
	}
}
