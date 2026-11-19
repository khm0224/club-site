package com.bootcamp.backend.report.dto;

import com.bootcamp.backend.report.entity.SanctionType;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * 신고를 근거로 제재 { sanctionType, reason, memo?, days? }.
 * reason = 당사자에게 보여 주는 사유 (신고한 사람 · 신고 글은 넣지 않음), memo = 관리자만 보는 메모.
 * 경고(WARNING) · 영구 정지(BAN)는 기간 없음, 일시 정지(SUSPENSION)는 days(1~90일) 필수.
 * 영구 정지는 진행 중인 운송이 없을 때만 (아니면 409)
 */
public record ReportSanctionRequest(
		@NotNull(message = "제재 종류를 골라 주세요.") SanctionType sanctionType,
		@NotBlank(message = "당사자에게 보여 줄 사유를 적어 주세요.") @Size(max = 500, message = "사유는 500자 이하로 적어 주세요.") String reason,
		@Size(max = 1000, message = "관리자 메모는 1000자 이하로 적어 주세요.") String memo,
		Integer days) {
}
