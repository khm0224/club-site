package com.bootcamp.backend.report.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** 신고 기각 { memo }: 기각 사유는 꼭 남김 (처리자 · 시각 · 사유, 02 SD5). 신고한 사람 · 신고당한 사람에게는 보이지 않음 */
public record ReportDismissRequest(
		@NotBlank(message = "기각 사유를 적어 주세요.") @Size(max = 1000, message = "기각 사유는 1000자 이하로 적어 주세요.") String memo) {
}
