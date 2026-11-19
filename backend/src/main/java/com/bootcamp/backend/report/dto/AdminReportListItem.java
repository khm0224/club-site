package com.bootcamp.backend.report.dto;

import java.time.LocalDateTime;

import com.bootcamp.backend.report.entity.Report;
import com.bootcamp.backend.report.entity.ReportReason;
import com.bootcamp.backend.report.entity.ReportStatus;

/** 관리자 신고 목록의 한 줄 (오래된 것부터). 글 전체는 상세에서 */
public record AdminReportListItem(Long reportId, ReportStatus status, String statusLabel, ReportReason reasonCode,
		String reasonLabel, String reporterName, String reportedName, Long shipmentId, String shipmentTitle,
		LocalDateTime createdAt, LocalDateTime handledAt) {

	public static AdminReportListItem from(Report r) {
		return new AdminReportListItem(r.getReportId(), r.getStatus(), r.getStatus().getLabel(), r.getReasonCode(),
				r.getReasonCode().getLabel(), r.getReporterUser().getName(), r.getReportedUser().getName(),
				r.getShipment().getShipmentId(), r.getShipment().getTitle(), r.getCreatedAt(), r.getHandledAt());
	}
}
