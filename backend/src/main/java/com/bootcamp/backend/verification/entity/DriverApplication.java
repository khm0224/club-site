package com.bootcamp.backend.verification.entity;

import java.time.LocalDate;
import java.time.LocalDateTime;

import com.bootcamp.backend.common.entity.BaseTimeEntity;
import com.bootcamp.backend.user.entity.AffiliationType;
import com.bootcamp.backend.user.entity.Company;
import com.bootcamp.backend.user.entity.CompanyMember;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.vehicle.entity.Vehicle;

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
 * 기사 인증 신청서 - driver_applications. 입력값 원문 + 심사 결과 기록 (거절돼도 남음).
 * ID 가 IDENTITY 라 save() = 바로 INSERT → 연결 칸까지 다 채운 상태로만 만들어지도록 생성 메서드 2개만 둠 (5단계 7번)
 */
@Entity
@Table(name = "driver_applications", indexes = {
		@Index(name = "ix_driver_applications_driver", columnList = "driver_id, created_at"),
		@Index(name = "ix_driver_applications_status", columnList = "status, submitted_at") })
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class DriverApplication extends BaseTimeEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long applicationId;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "driver_id", nullable = false)
	private Driver driver;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private ApplicationKind applicationKind;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private RequestedType requestedType;

	/** COMPANY · HYBRID 일 때 DIRECT / JIIP. INDIVIDUAL 이면 null */
	@Enumerated(EnumType.STRING)
	@Column(length = 20)
	private AffiliationType requestedAffiliationType;

	@Column(length = 100)
	private String mainLocation;

	@Column(length = 50)
	private String licenseNumber;

	private LocalDate licenseExpiryDate;

	@Column(length = 50)
	private String freightCertificateNumber;

	/** 입력한 본인 사업자번호 원문 (거절돼도 보관) */
	@Column(length = 20)
	private String businessNumberInput;

	/** 입력한 소속 운송사 사업자번호 원문 */
	@Column(length = 20)
	private String carrierBusinessNumberInput;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "independent_business_company_id")
	private Company independentBusinessCompany;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "company_member_id")
	private CompanyMember companyMember;

	/** A 에서는 안 씀 (ver08 칸 맞춤) */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "vehicle_id")
	private Vehicle vehicle;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private ApplicationStatus status;

	private LocalDateTime submittedAt;

	/** 심사한 관리자. null = 시스템 자동 심사 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "reviewed_by_user_id")
	private User reviewedByUser;

	private LocalDateTime reviewedAt;

	@Column(columnDefinition = "text")
	private String rejectionReason;

	@Column(columnDefinition = "text")
	private String applicantNote;

	/** 신청 화면에서 받은 입력값 원문 */
	public record Input(RequestedType requestedType, AffiliationType requestedAffiliationType, String mainLocation,
			String licenseNumber, LocalDate licenseExpiryDate, String freightCertificateNumber,
			String businessNumberInput, String carrierBusinessNumberInput) {
	}

	/** 자동 심사 승인. 본인 사업체 · 소속은 이 신청서보다 먼저 저장된 것 (5단계 6 → 7 순서) */
	public static DriverApplication approved(Driver driver, Input input, Company independentBusiness,
			CompanyMember companyMember) {
		DriverApplication a = reviewed(driver, input, ApplicationStatus.APPROVED);
		a.independentBusinessCompany = independentBusiness;
		a.companyMember = companyMember;
		a.requireLinksMatchType();
		return a;
	}

	/** 자동 심사 거절. 연결 칸은 비움 (거절 행은 chk_driver_application_type 대상 아님) */
	public static DriverApplication rejected(Driver driver, Input input, String reason) {
		DriverApplication a = reviewed(driver, input, ApplicationStatus.REJECTED);
		a.rejectionReason = reason;
		return a;
	}

	private static DriverApplication reviewed(Driver driver, Input input, ApplicationStatus status) {
		LocalDateTime now = LocalDateTime.now();
		DriverApplication a = new DriverApplication();
		a.driver = driver;
		a.applicationKind = ApplicationKind.INITIAL;
		a.requestedType = input.requestedType();
		a.requestedAffiliationType = input.requestedAffiliationType();
		a.mainLocation = input.mainLocation();
		a.licenseNumber = input.licenseNumber();
		a.licenseExpiryDate = input.licenseExpiryDate();
		a.freightCertificateNumber = input.freightCertificateNumber();
		a.businessNumberInput = input.businessNumberInput();
		a.carrierBusinessNumberInput = input.carrierBusinessNumberInput();
		a.status = status;
		a.submittedAt = now;
		a.reviewedAt = now;
		a.reviewedByUser = null;
		return a;
	}

	/** chk_driver_application_type 과 같은 규칙. 어기면 저장 때 DB 에러라서, 그 전에 원인이 보이는 에러로 멈춤 (코드 버그) */
	private void requireLinksMatchType() {
		boolean hasBusiness = independentBusinessCompany != null;
		boolean hasMember = companyMember != null;
		boolean ok = switch (requestedType) {
			case INDIVIDUAL -> hasBusiness && !hasMember;
			case COMPANY -> !hasBusiness && hasMember;
			case HYBRID -> hasBusiness && hasMember;
		};
		if (!ok) {
			throw new IllegalStateException("신청 유형(" + requestedType + ")과 본인 사업체 · 소속 연결이 맞지 않습니다.");
		}
	}
}
