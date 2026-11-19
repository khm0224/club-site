package com.bootcamp.backend.report.dto;

import com.bootcamp.backend.report.entity.ReportReason;

import jakarta.validation.constraints.NotNull;

/**
 * 신고하기 { shipmentAssignmentId, reasonCode, description }.
 * 신고당할 사람 칸은 일부러 없음: 서버가 그 배차의 상대방으로 정함 (보내도 무시, 02 SD4).
 * 글 길이(앞뒤 공백을 뺀 10~1,000자)는 서비스가 검사 (DB chk_report_description 도 trim 기준)
 */
public record ReportRequest(
		@NotNull(message = "신고할 운송을 골라 주세요.") Long shipmentAssignmentId,
		@NotNull(message = "신고 사유를 골라 주세요.") ReportReason reasonCode,
		@NotNull(message = "신고 내용을 적어 주세요.") String description) {
}
