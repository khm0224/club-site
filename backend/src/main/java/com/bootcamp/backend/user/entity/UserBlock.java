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
 * 차단 - user_blocks (4-2 B5). 칸 선언만, 차단 · 해제와 목록 · 지원 · 선정에서 거르기는 P6.
 * 진행 중 차단(released_at NULL)은 상대별 1건 (ux_user_block_active). 자기 차단 불가.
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
}
