package com.bootcamp.backend.notification.repository;

import org.springframework.data.jpa.repository.JpaRepository;

import com.bootcamp.backend.notification.entity.Notification;

/** 알림 저장소. 목록 · 안 읽은 수 · 읽음 처리용 조회 메서드는 P6 가 추가 */
public interface NotificationRepository extends JpaRepository<Notification, Long> {
}
