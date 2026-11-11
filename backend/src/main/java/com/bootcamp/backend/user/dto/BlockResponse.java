package com.bootcamp.backend.user.dto;

import java.time.LocalDateTime;

import com.bootcamp.backend.user.entity.UserBlock;

/** 내가 차단한 회원 1명. userId = 차단당한 사람 (해제할 때 이 번호로) */
public record BlockResponse(Long blockId, Long userId, String name, String reason, LocalDateTime createdAt) {

	public static BlockResponse from(UserBlock b) {
		return new BlockResponse(b.getBlockId(), b.getBlockedUser().getUserId(), b.getBlockedUser().getName(),
				b.getReason(), b.getCreatedAt());
	}
}
