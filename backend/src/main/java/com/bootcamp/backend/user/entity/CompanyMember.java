package com.bootcamp.backend.user.entity;

import java.time.LocalDateTime;

import jakarta.persistence.Column;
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
import jakarta.persistence.UniqueConstraint;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** 회원이 어느 회사 소속인지 - company_members. 1차는 가입자 본인을 OWNER 로 1행만 만듭니다. */
@Entity
@Table(name = "company_members",
		uniqueConstraints = @UniqueConstraint(columnNames = { "user_id", "company_id" }))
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

	private LocalDateTime joinedAt;

	private LocalDateTime leftAt;

	public static CompanyMember owner(User user, Company company) {
		CompanyMember member = new CompanyMember();
		member.user = user;
		member.company = company;
		member.memberRole = MemberRole.OWNER;
		member.status = MemberStatus.ACTIVE;
		member.joinedAt = LocalDateTime.now();
		return member;
	}
}
