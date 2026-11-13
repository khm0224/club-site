package com.bootcamp.backend.user.dto;

import java.time.LocalDateTime;

import com.bootcamp.backend.user.entity.AffiliationType;
import com.bootcamp.backend.user.entity.CompanyMember;
import com.bootcamp.backend.user.entity.MemberStatus;

/** 운송사 ADMIN 이 보는 소속 기사 한 명 (P3-8). 승인 · 거절 전에 누구인지 알 수 있게 이름 · 이메일 · 연락처 */
public record CompanyMemberResponse(Long companyMemberId, String name, String email, String phone,
		AffiliationType affiliationType, String affiliationLabel, MemberStatus status, LocalDateTime requestedAt,
		LocalDateTime approvedAt, LocalDateTime joinedAt, String rejectionReason) {

	public static CompanyMemberResponse from(CompanyMember m) {
		AffiliationType type = m.getAffiliationType();
		return new CompanyMemberResponse(m.getCompanyMemberId(), m.getUser().getName(), m.getUser().getEmail(),
				m.getUser().getPhone(), type, type == null ? null : type == AffiliationType.DIRECT ? "직영" : "지입",
				m.getStatus(), m.getRequestedAt(), m.getApprovedAt(), m.getJoinedAt(), m.getRejectionReason());
	}
}
