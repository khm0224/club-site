package com.bootcamp.backend.user.entity;

import java.time.LocalDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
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

/**
 * 차단 - user_blocks (4-2 B5). 차단 · 해제 · 확인은 UserBlockService (P6-4).
 * 진행 중 차단(released_at NULL)은 상대별 1건 (ux_user_block_active). 자기 차단 불가 (chk_block_not_self).
 * 해제해도 행을 지우지 않고 released_at 만 기록 → 다시 차단하면 새 행.
 */
@Entity
@Table(name = "user_blocks")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class UserBlock {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long blockId;

	/** 차단한 사람 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "blocker_user_id", nullable = false)
	private User blockerUser;

	/** 차단당한 사람 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "blocked_user_id", nullable = false)
	private User blockedUser;

	@Column(columnDefinition = "text")
	private String reason;

	@Column(nullable = false, updatable = false)
	private LocalDateTime createdAt;

	/** NULL = 차단 중 */
	private LocalDateTime releasedAt;

	public static UserBlock of(User blocker, User blocked, String reason, LocalDateTime now) {
		UserBlock b = new UserBlock();
		b.blockerUser = blocker;
		b.blockedUser = blocked;
		b.reason = reason;
		b.createdAt = now;
		return b;
	}

	/** 해제 (이미 해제됐으면 그대로) */
	public void release(LocalDateTime now) {
		if (releasedAt == null) {
			releasedAt = now;
		}
	}

	public boolean isActive() {
		return releasedAt == null;
	}
}
