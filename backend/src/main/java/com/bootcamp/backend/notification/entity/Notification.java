package com.bootcamp.backend.notification.entity;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;

import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.user.entity.User;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** 알림함 - notifications (4-2 B4). 보내기는 NotificationService.send, 목록 · 읽음 API 와 화면은 P6 */
@Entity
@Table(name = "notifications")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Notification {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long notificationId;

	/** 받는 사람 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "user_id", nullable = false)
	private User user;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 40)
	private NotificationType type;

	@Column(nullable = false, length = 100)
	private String title;

	@Column(nullable = false, columnDefinition = "text")
	private String body;

	/** 관련 요청 (없으면 NULL) → 알림을 누르면 이 요청으로 이동 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "shipment_id")
	private Shipment shipment;

	/** NULL = 안 읽음 */
	private LocalDateTime readAt;

	@Column(nullable = false, updatable = false)
	private LocalDateTime createdAt;

	public static Notification of(User user, NotificationType type, String title, String body, Shipment shipment) {
		Notification n = new Notification();
		n.user = user;
		n.type = type;
		n.title = title;
		n.body = body;
		n.shipment = shipment;
		n.createdAt = LocalDateTime.now();
		return n;
	}

	/** 읽음 처리 (P6). 이미 읽었으면 그대로 */
	public void markRead() {
		if (readAt == null) {
			// PostgreSQL timestamp의 마이크로초 정밀도에 맞춰 첫 응답과 재조회 값을 일치시킵니다.
			readAt = LocalDateTime.now().truncatedTo(ChronoUnit.MICROS);
		}
	}

	public boolean isRead() {
		return readAt != null;
	}
}
