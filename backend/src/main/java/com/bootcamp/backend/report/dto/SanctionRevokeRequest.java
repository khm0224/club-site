package com.bootcamp.backend.report.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** 제재 취소 { reason }: 취소 사유는 꼭 남김 (취소한 관리자 · 시각 · 사유, 02 SD5). 당사자에게는 사유를 알리지 않음 */
public record SanctionRevokeRequest(
		@NotBlank(message = "취소 사유를 적어 주세요.") @Size(max = 1000, message = "취소 사유는 1000자 이하로 적어 주세요.") String reason) {
}
