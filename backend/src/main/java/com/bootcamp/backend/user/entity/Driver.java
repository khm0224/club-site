package com.bootcamp.backend.user.entity;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

import org.hibernate.annotations.ColumnDefault;

import com.bootcamp.backend.common.entity.BaseTimeEntity;
import com.bootcamp.backend.common.entity.VerificationStatus;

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
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * 기사 추가 정보 - drivers (users 와 1:1, ver18). 기사 유형은 칸이 아니라 driver_applications 의 requested_type × 소속 관계로 표현.
 * 승인(APPROVED)이면 면허 번호 · 면허 유효기간 · 화물운송 자격번호 · 승인 시각 필수 (chk_driver_approved_license, M2)
 */
@Entity
@Table(name = "drivers")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Driver extends BaseTimeEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long driverId;

	@OneToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "user_id", nullable = false, unique = true)
	private User user;

	@Column(length = 100)
	private String mainLocation;

	@Column(length = 50)
	private String licenseNumber;

	private LocalDate licenseExpiryDate;

	/** 화물운송 종사자격 번호. 인증 승인 때 채움 */
	@Column(length = 50)
	private String freightCertificateNumber;

	/** 본인 사업체(사업자등록) 보유 여부. 지입도 true. independentBusinessCompany 와 항상 같이 바뀜 (chk_driver_business) */
	@ColumnDefault("false")
	@Column(nullable = false)
	private boolean operatesIndependently;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "independent_business_company_id")
	private Company independentBusinessCompany;

	@Enumerated(EnumType.STRING)
	@ColumnDefault("'NOT_APPROVED'")
	@Column(nullable = false, length = 20)
	private VerificationStatus verificationStatus = VerificationStatus.NOT_APPROVED;

	private LocalDateTime verifiedAt;

	/** 승인한 관리자. null = 시스템 자동 승인 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "verified_by_user_id")
	private User verifiedByUser;

	/** 지금 배차 가능 여부. false 면 요청 수락 불가 */
	@Column(name = "is_drivable", nullable = false)
	private boolean drivable;

	private LocalTime preferredStartTime;

	private LocalTime preferredEndTime;

	@Column(length = 255)
	private String profileImagePath;

	@Builder
	private Driver(User user, String mainLocation, String licenseNumber, LocalDate licenseExpiryDate,
			LocalTime preferredStartTime, LocalTime preferredEndTime) {
		this.user = user;
		this.mainLocation = mainLocation;
		this.licenseNumber = licenseNumber;
		this.licenseExpiryDate = licenseExpiryDate;
		this.preferredStartTime = preferredStartTime;
		this.preferredEndTime = preferredEndTime;
		this.drivable = true;
	}

	/**
	 * 기사 인증 승인 (시스템 자동 → verifiedByUser = null).
	 * independentBusiness 가 null 이면(직영) 본인 사업체 없음. operatesIndependently 를 이 값으로 같이 정해서 chk_driver_business 를 항상 지킴.
	 */
	public void approve(String licenseNumber, LocalDate licenseExpiryDate, String freightCertificateNumber,
			Company independentBusiness) {
		if (licenseNumber == null || licenseExpiryDate == null || freightCertificateNumber == null) {
			// chk_driver_approved_license 와 같은 규칙. 어기면 저장 때 DB 에러 → 그 전에 원인이 보이게 멈춤 (코드 버그)
			throw new IllegalStateException("기사 승인에는 면허 번호 · 면허 유효기간 · 화물운송 자격번호가 모두 필요합니다.");
		}
		this.licenseNumber = licenseNumber;
		this.licenseExpiryDate = licenseExpiryDate;
		this.freightCertificateNumber = freightCertificateNumber;
		this.independentBusinessCompany = independentBusiness;
		this.operatesIndependently = independentBusiness != null;
		this.verificationStatus = VerificationStatus.APPROVED;
		this.verifiedAt = LocalDateTime.now();
		this.verifiedByUser = null;
	}

	public boolean isApproved() {
		return verificationStatus == VerificationStatus.APPROVED;
	}

	/** 프로필 사진 저장 식별자 (FileStorage key). 경로가 아니라 서버가 만든 값 (3차 A1) */
	public void changeProfileImage(String storageKey) {
		this.profileImagePath = storageKey;
	}

	public void clearProfileImage() {
		this.profileImagePath = null;
	}

	public void changeDrivable(boolean drivable) {
		this.drivable = drivable;
	}
}
