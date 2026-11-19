package com.bootcamp.backend.report.dto;

import com.bootcamp.backend.report.entity.SanctionType;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * 신고 없이 관리자가 회원에게 바로 제재 { email, sanctionType, reason, days? } (01 C1 "report_id NULL").
 * 회원은 이메일로 찾음 (회원 검색 화면이 없어서). reason = 당사자에게 보여 주는 사유. 기간 · 영구 정지 규칙은 신고 제재와 같음.
 * 관리자 메모를 담을 신고가 없으므로 memo 는 없음
 */
public record DirectSanctionRequest(
		@NotBlank(message = "제재할 회원의 이메일을 적어 주세요.") @Size(max = 255, message = "이메일이 너무 깁니다.") String email,
		@NotNull(message = "제재 종류를 골라 주세요.") SanctionType sanctionType,
		@NotBlank(message = "당사자에게 보여 줄 사유를 적어 주세요.") @Size(max = 500, message = "사유는 500자 이하로 적어 주세요.") String reason,
		Integer days) {
}
