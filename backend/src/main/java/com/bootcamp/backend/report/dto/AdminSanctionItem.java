package com.bootcamp.backend.report.dto;

import java.time.LocalDateTime;

import com.bootcamp.backend.report.entity.SanctionType;
import com.bootcamp.backend.report.entity.UserSanction;

/** 관리자 제재 목록의 한 줄 (최근 것부터). 취소하려면 sanctionId 가 필요 */
public record AdminSanctionItem(Long sanctionId, Long userId, String userName, SanctionType sanctionType,
		String typeLabel, String reason, LocalDateTime startsAt, LocalDateTime endsAt, boolean active,
		Long reportId, String createdByName, LocalDateTime createdAt, LocalDateTime revokedAt, String revokeReason,
		String appealText, LocalDateTime appealedAt, String appealReply, LocalDateTime appealRepliedAt) {

	public static AdminSanctionItem from(UserSanction s, LocalDateTime now) {
		return new AdminSanctionItem(s.getSanctionId(), s.getUser().getUserId(), s.getUser().getName(),
				s.getSanctionType(), s.getSanctionType().getLabel(), s.getReason(), s.getStartsAt(), s.getEndsAt(),
				s.isActiveAt(now), s.getReport() == null ? null : s.getReport().getReportId(),
				s.getCreatedByUser().getName(), s.getCreatedAt(), s.getRevokedAt(), s.getRevokeReason(),
				s.getAppealText(), s.getAppealedAt(), s.getAppealReply(), s.getAppealRepliedAt());
	}
}
