package com.bootcamp.backend.user.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** 소속 신청 거절 (P3-8): 사유 필수 (DB chk_company_member_rejected) */
public record MemberRejectRequest(
		@NotBlank(message = "거절 사유를 입력해 주세요.") @Size(max = 500, message = "거절 사유는 500자 이내로 입력해 주세요.") String reason) {
}
