package com.bootcamp.backend.verification.dto;

import java.time.LocalDateTime;
import java.util.List;

import com.bootcamp.backend.verification.entity.ApplicationStatus;

/**
 * 인증 신청 결과 (6-2 기사 · 6-3 회사 공통). 거절이어도 HTTP 200 → 화면은 status 로 분기.
 * applicationId 는 기사 신청서 id (회사 인증은 null)
 */
public record VerificationResultResponse(Long applicationId, ApplicationStatus status, LocalDateTime verifiedAt,
		List<CheckView> checks) {
}
