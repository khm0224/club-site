package com.bootcamp.backend.report.dto;

import java.time.LocalDateTime;
import java.util.List;

import com.bootcamp.backend.assignment.entity.VisitRole;
import com.bootcamp.backend.report.entity.ReportReason;
import com.bootcamp.backend.report.entity.ReportStatus;

/**
 * 관리자 신고 상세 (01 C1 ④): 신고 내용 + 운송 기록 + 양쪽의 지난 신고 · 제재 수 · 받은 평점.
 * 신고 글 · 관리자 메모(adminMemo)는 관리자만 봄 — 이 응답은 /api/admin/** 로만 나감.
 */
public record AdminReportDetail(
		Long reportId, ReportStatus status, String statusLabel, ReportReason reasonCode, String reasonLabel,
		String description, String adminMemo, String handledByName, LocalDateTime handledAt, LocalDateTime createdAt,
		Party reporter, Party reported, ShipmentInfo shipment, AssignmentInfo assignment, List<VisitLine> visits) {

	/**
	 * 신고한 사람 · 신고당한 사람 한쪽의 기록. reportsDismissed = 이 사람이 낸 신고 중 기각된 수 (거짓 신고가 반복되는지 보는 값, 01 C1 ⑧).
	 * ratingAverage 는 받은 평가가 없으면 null. sanctionsReceived 는 취소된 것을 포함하고, 그중 취소된 수가 sanctionsRevoked
	 */
	public record Party(Long userId, String name, String userType, long reportsFiled, long reportsDismissed,
			long reportsReceived, long sanctionsReceived, long sanctionsRevoked, Double ratingAverage, long ratingCount) {
	}

	public record ShipmentInfo(Long shipmentId, String title, String statusLabel, String pickupAddress,
			String deliveryAddress) {
	}

	public record AssignmentInfo(Long assignmentId, String statusLabel, LocalDateTime acceptedAt,
			LocalDateTime departedAt, LocalDateTime pickedUpAt, LocalDateTime deliveredAt, LocalDateTime endedAt,
			String cancellationReason) {
	}

	/** 지점별 운행 기록 (최초 상차지 → 경유지 → 최종 하차지 → 복귀지 순서) */
	public record VisitLine(VisitRole visitRole, String visitRoleLabel, String address, LocalDateTime arrivedAt,
			LocalDateTime completedAt, String receiverName, String memo) {
	}
}
