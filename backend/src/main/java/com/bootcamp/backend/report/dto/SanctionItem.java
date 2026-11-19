package com.bootcamp.backend.report.dto;

import java.time.LocalDateTime;

import com.bootcamp.backend.report.entity.SanctionType;
import com.bootcamp.backend.report.entity.UserSanction;

/**
 * 내가 받은 제재 1건 (정지 안내 · 내 제재 내역용). reason 은 당사자에게 보여 주는 글.
 * 신고한 사람 · 신고 글 · 관리자 · 취소 사유는 내려 주지 않음. active = 지금 효력이 있는가 (경고는 늘 false).
 * canAppeal = 이의 제기를 낼 수 있는가 (1번, 취소 · 영구 정지 제외). 이의 제기 글과 관리자 답은 본인 것이라 보여 줌
 */
public record SanctionItem(Long sanctionId, SanctionType sanctionType, String typeLabel, String reason,
		LocalDateTime startsAt, LocalDateTime endsAt, boolean active, boolean revoked, LocalDateTime createdAt,
		boolean canAppeal, String appealText, LocalDateTime appealedAt, String appealReply,
		LocalDateTime appealRepliedAt) {

	public static SanctionItem from(UserSanction s, LocalDateTime now) {
		return new SanctionItem(s.getSanctionId(), s.getSanctionType(), s.getSanctionType().getLabel(), s.getReason(),
				s.getStartsAt(), s.getEndsAt(), s.isActiveAt(now), s.getRevokedAt() != null, s.getCreatedAt(),
				s.canAppeal(), s.getAppealText(), s.getAppealedAt(), s.getAppealReply(), s.getAppealRepliedAt());
	}
}
