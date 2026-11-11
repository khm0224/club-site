package com.bootcamp.backend.notification.repository;

import java.time.LocalDateTime;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.bootcamp.backend.notification.entity.Notification;

/** 알림 저장소. 보내기는 NotificationService(P0), 목록 · 안 읽은 수 · 읽음 처리는 NotificationInboxService(P6-2) */
public interface NotificationRepository extends JpaRepository<Notification, Long> {

	/** 내 알림 전체 (인덱스 user_id, read_at, created_at) */
	Page<Notification> findByUser_UserId(Long userId, Pageable pageable);

	/** 내 안 읽은 알림만 */
	Page<Notification> findByUser_UserIdAndReadAtIsNull(Long userId, Pageable pageable);

	/** 헤더 벨의 숫자 */
	long countByUser_UserIdAndReadAtIsNull(Long userId);

	/** 모두 읽음: 안 읽은 것만 한 번에 (이미 읽은 알림의 읽은 시각은 그대로). 바꾼 행 수를 돌려줌 */
	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query("update Notification n set n.readAt = :now where n.user.userId = :userId and n.readAt is null")
	int markAllRead(@Param("userId") Long userId, @Param("now") LocalDateTime now);
}
