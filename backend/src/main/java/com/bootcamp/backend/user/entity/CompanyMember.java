package com.bootcamp.backend.user.entity;

import java.time.LocalDateTime;
import java.util.Objects;

import org.hibernate.annotations.ColumnDefault;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * 회원이 어느 회사 소속인지 - company_members.
 * "진행 중 · 활성 소속은 회사당 1개" 는 부분 UNIQUE(ux_company_member_active)로 막음 → 로드맵 4-3 (2) 에서 직접 생성
 */
@Entity
@Table(name = "company_members",
		indexes = @Index(name = "ix_company_members_company", columnList = "company_id, status"))
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class CompanyMember {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long companyMemberId;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "user_id", nullable = false)
	private User user;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "company_id", nullable = false)
	private Company company;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private MemberRole memberRole;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private MemberStatus status;

	/** 운전자 관계: DIRECT(직영) / JIIP(지입). 기사가 아닌 담당자는 null */
	@Enumerated(EnumType.STRING)
	@Column(length = 20)
	private AffiliationType affiliationType;

	@ColumnDefault("now()")
	@Column(nullable = false)
	private LocalDateTime requestedAt;

	/** 승인한 회사 담당자. null = 시스템 자동 승인 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "approved_by_user_id")
	private User approvedByUser;

	private LocalDateTime approvedAt;

	@Column(columnDefinition = "text")
	private String rejectionReason;

	private LocalDateTime joinedAt;

	private LocalDateTime leftAt;

	/** 회사 화주 가입자 본인 */
	public static CompanyMember owner(User user, Company company) {
		return activeNow(user, company, MemberRole.OWNER);
	}

	/** 기사 인증 승인으로 생기는 운송사 소속 (시스템 자동 승인) */
	public static CompanyMember driverAffiliation(User user, Company company, AffiliationType affiliationType) {
		CompanyMember m = activeNow(user, company, MemberRole.DRIVER);
		m.affiliationType = Objects.requireNonNull(affiliationType, "기사 소속은 affiliationType 이 필요합니다.");
		return m;
	}

	private static CompanyMember activeNow(User user, Company company, MemberRole role) {
		LocalDateTime now = LocalDateTime.now();
		CompanyMember m = new CompanyMember();
		m.user = user;
		m.company = company;
		m.memberRole = role;
		m.status = MemberStatus.ACTIVE;
		m.requestedAt = now;
		m.approvedAt = now;
		m.joinedAt = now;
		return m;
	}

	/** 퇴사 처리 (회사 인증 때 인증 못 한 다른 담당자 내보내기 - 6단계 8번) */
	public void leave() {
		this.status = MemberStatus.LEFT;
		this.leftAt = LocalDateTime.now();
	}

	public boolean isActive() {
		return status == MemberStatus.ACTIVE;
	}
}
