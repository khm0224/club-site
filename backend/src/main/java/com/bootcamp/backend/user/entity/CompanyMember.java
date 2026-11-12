package com.bootcamp.backend.user.entity;

import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

import org.hibernate.annotations.ColumnDefault;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * 회원이 어느 회사 소속인지 - company_members (ver18).
 * 회사 내 역할은 칸 하나(member_role)가 아니라 company_member_roles 테이블 (소속 1건에 여러 개).
 * 1차 값 대응: OWNER → ADMIN + REQUESTER, MANAGER → REQUESTER, DRIVER → DRIVER (2차_내용 P0-3).
 * "진행 중 소속은 회사당 1개" 는 부분 UNIQUE(ux_company_member_active).
 */
@Entity
@Table(name = "company_members")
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

	/** company_member_roles (기본키 = 소속 + 역할 → 같은 역할 중복 불가) */
	@ElementCollection(fetch = FetchType.LAZY)
	@CollectionTable(name = "company_member_roles", joinColumns = @JoinColumn(name = "company_member_id"))
	@Enumerated(EnumType.STRING)
	@Column(name = "role", nullable = false, length = 20)
	private Set<CompanyRole> roles = new HashSet<>();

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

	/** 승인한 회사 담당자. null = 회사를 만든 사람 · 시스템 자동 승인 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "approved_by_user_id")
	private User approvedByUser;

	private LocalDateTime approvedAt;

	@Column(columnDefinition = "text")
	private String rejectionReason;

	private LocalDateTime joinedAt;

	private LocalDateTime leftAt;

	/** 회사 화주 가입자 본인 (1차 OWNER) */
	public static CompanyMember owner(User user, Company company) {
		return activeNow(user, company, EnumSet.of(CompanyRole.ADMIN, CompanyRole.REQUESTER));
	}

	/** 기사 인증 승인으로 생기는 운송사 소속 (시스템 자동 승인) */
	public static CompanyMember driverAffiliation(User user, Company company, AffiliationType affiliationType) {
		CompanyMember m = activeNow(user, company, EnumSet.of(CompanyRole.DRIVER));
		m.affiliationType = Objects.requireNonNull(affiliationType, "기사 소속은 affiliationType 이 필요합니다.");
		return m;
	}

	private static CompanyMember activeNow(User user, Company company, Set<CompanyRole> roles) {
		LocalDateTime now = LocalDateTime.now();
		CompanyMember m = new CompanyMember();
		m.user = user;
		m.company = company;
		m.roles.addAll(roles);
		m.status = MemberStatus.ACTIVE;
		m.requestedAt = now;
		m.approvedAt = now;
		m.joinedAt = now;
		return m;
	}

	/** 퇴사 처리 (회사 인증 때 인증 못 한 다른 담당자 내보내기 · 탈퇴 S6). LEFT ⇔ left_at (chk_company_member_left_at) */
	public void leave() {
		this.status = MemberStatus.LEFT;
		this.leftAt = LocalDateTime.now();
	}

	/** 소속 신청 승인 (P3-8). ACTIVE ⇒ approved_at · joined_at 필수 (chk_company_member_active). 상태 확인은 서비스에서 */
	public void approve(User approver) {
		LocalDateTime now = LocalDateTime.now();
		this.status = MemberStatus.ACTIVE;
		this.approvedByUser = approver;
		this.approvedAt = now;
		this.joinedAt = now;
	}

	/** 소속 신청 거절 (P3-8). REJECTED ⇒ 사유 필수 (chk_company_member_rejected) */
	public void reject(String reason) {
		this.status = MemberStatus.REJECTED;
		this.rejectionReason = reason;
	}

	public boolean isPending() {
		return status == MemberStatus.PENDING;
	}

	public boolean isActive() {
		return status == MemberStatus.ACTIVE;
	}

	public boolean hasRole(CompanyRole role) {
		return roles.contains(role);
	}
}
