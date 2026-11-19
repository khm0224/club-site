package com.bootcamp.backend.report.dto;

import java.time.LocalDateTime;

import com.bootcamp.backend.report.entity.Report;
import com.bootcamp.backend.report.entity.ReportReason;
import com.bootcamp.backend.report.entity.ReportStatus;

/**
 * 내가 낸 신고 1건. 관리자 메모(adminMemo)와 처리한 관리자는 내려 주지 않음.
 * 신고당한 사람은 이름만 (신고한 사람은 상대가 누군지 이미 알고 있음. 회원 번호는 안 줌)
 */
public record ReportItem(Long reportId, Long shipmentId, Long shipmentAssignmentId, ReportReason reasonCode,
		String reasonLabel, String description, ReportStatus status, String statusLabel, String reportedName,
		LocalDateTime createdAt, LocalDateTime handledAt) {

	public static ReportItem from(Report r) {
		return new ReportItem(r.getReportId(), r.getShipment().getShipmentId(),
				r.getShipmentAssignment().getShipmentAssignmentId(), r.getReasonCode(), r.getReasonCode().getLabel(),
				r.getDescription(), r.getStatus(), r.getStatus().getLabel(), r.getReportedUser().getName(),
				r.getCreatedAt(), r.getHandledAt());
	}
}
