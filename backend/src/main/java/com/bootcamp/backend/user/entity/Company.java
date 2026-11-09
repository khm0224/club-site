package com.bootcamp.backend.user.entity;

import java.time.LocalDate;
import java.time.LocalDateTime;

import org.hibernate.annotations.ColumnDefault;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import com.bootcamp.backend.common.entity.VerificationStatus;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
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
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * 회사 정보 - companies (ver18). 사업자번호 1개 = 1행.
 * 회사 종류는 칸 하나(company_type)가 아니라 is_shipper · is_carrier 두 플래그 (둘 다 가능) + business_type.
 */
@Entity
@Table(name = "companies")
@EntityListeners(AuditingEntityListener.class)
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Company {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long companyId;

	@Column(nullable = false, length = 150)
	private String companyName;

	@Column(nullable = false, unique = true, length = 20)
	private String businessNumber;

	@Column(length = 100)
	private String representativeName;

	/** 개업일자 (국세청 진위확인용) */
	private LocalDate openDate;

	@Column(length = 20)
	private String phone;

	@Column(length = 255)
	private String address;

	/** 개인사업자 / 법인 */
	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private BusinessType businessType;

	/** 화주 사업체 여부 */
	@ColumnDefault("false")
	@Column(name = "is_shipper", nullable = false)
	private boolean shipper;

	/** 운송 사업체 여부 (운송사 · 기사 본인 사업체) */
	@ColumnDefault("false")
	@Column(name = "is_carrier", nullable = false)
	private boolean carrier;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private CompanyStatus status;

	@Enumerated(EnumType.STRING)
	@ColumnDefault("'NOT_APPROVED'")
	@Column(nullable = false, length = 20)
	private VerificationStatus verificationStatus = VerificationStatus.NOT_APPROVED;

	private LocalDateTime verifiedAt;

	/** 승인한 관리자. null = 시스템 자동 승인 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "verified_by_user_id")
	private User verifiedByUser;

	/** 마지막 거절 사유. 승인되면 null (chk_company_verification_reason) */
	@Column(columnDefinition = "text")
	private String verificationRejectionReason;

	@CreatedDate
	@Column(nullable = false, updatable = false)
	private LocalDateTime createdAt;

	@LastModifiedDate
	private LocalDateTime updatedAt;

	/** 회사 화주 가입 (인증 전). businessType 은 registry 값 또는 사업자번호로 추정 (인증 때 registry 값으로 맞춤) */
	@Builder
	private Company(String companyName, String businessNumber, String representativeName, String phone, String address,
			BusinessType businessType) {
		this.companyName = companyName;
		this.businessNumber = businessNumber;
		this.representativeName = representativeName;
		this.phone = phone;
		this.address = address;
		this.businessType = businessType;
		this.shipper = true;
		this.carrier = false;
		this.status = CompanyStatus.ACTIVE;
	}

	/** 기사 인증이 registry 로 확인한 사업체(운송사 · 기사 본인 사업체)를 처음 만들 때. 이미 확인됐으므로 바로 APPROVED */
	public static Company ofVerifiedCarrier(String companyName, String businessNumber, String representativeName,
			LocalDate openDate, BusinessType businessType) {
		Company c = new Company();
		c.companyName = companyName;
		c.businessNumber = businessNumber;
		c.representativeName = representativeName;
		c.openDate = openDate;
		c.businessType = businessType;
		c.shipper = false;
		c.carrier = true;
		c.status = CompanyStatus.ACTIVE;
		c.verificationStatus = VerificationStatus.APPROVED;
		c.verifiedAt = LocalDateTime.now();
		return c;
	}

	/** 회사 인증 때 입력한 값. 대표자명은 보냈을 때만 덮어씀 */
	public void applyVerificationInput(LocalDate openDate, String representativeName) {
		this.openDate = openDate;
		if (representativeName != null && !representativeName.isBlank()) {
			this.representativeName = representativeName.trim();
		}
	}

	/** 사업자 인증 통과. 회사명 · 사업자 형태는 registry 값으로 맞추고 거절 사유는 비움 */
	public void approve(String verifiedCompanyName, BusinessType verifiedBusinessType) {
		this.companyName = verifiedCompanyName;
		if (verifiedBusinessType != null) {
			this.businessType = verifiedBusinessType;
		}
		this.verificationStatus = VerificationStatus.APPROVED;
		this.verifiedAt = LocalDateTime.now();
		this.verifiedByUser = null;
		this.verificationRejectionReason = null;
	}

	/** 사업자 인증 실패. 상태는 NOT_APPROVED 그대로. APPROVED 인 회사에는 부르면 안 됨 (CHECK 위반) */
	public void reject(String reason) {
		if (isApproved()) {
			throw new IllegalStateException("승인된 회사는 거절 처리할 수 없습니다.");
		}
		this.verificationRejectionReason = reason;
	}

	/** 기사 인증에서 운송사 · 기사 본인 사업체로 쓰이게 된 회사 (화주 회사도 운송 사업체일 수 있음) */
	public void markCarrier() {
		this.carrier = true;
	}

	/** 인증 못 한 다른 담당자를 내보냈을 때. 그 사람이 넣은 연락처라 믿을 수 없음 */
	public void clearContact() {
		this.phone = null;
		this.address = null;
	}

	public boolean isApproved() {
		return verificationStatus == VerificationStatus.APPROVED;
	}
}
