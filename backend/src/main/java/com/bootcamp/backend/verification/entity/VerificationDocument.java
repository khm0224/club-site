package com.bootcamp.backend.verification.entity;

import java.time.LocalDate;
import java.time.LocalDateTime;

import com.bootcamp.backend.user.entity.Company;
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
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * 인증 서류 파일 - verification_documents. 칸 선언만, 업로드 · 심사는 3차 (2차는 가짜 등록 데이터로 인증).
 * target_type 에 맞는 연결 칸 1개만 채움 (chk_document_target). 파일 자체는 비공개 저장소에, 여기엔 storage_key 만.
 */
@Entity
@Table(name = "verification_documents")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class VerificationDocument {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long documentId;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private DocumentTargetType targetType;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "driver_id")
	private Driver driver;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "vehicle_id")
	private Vehicle vehicle;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "company_id")
	private Company company;

	/** 기사 등록 심사 신청에 연결 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "application_id")
	private DriverApplication application;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 40)
	private DocumentType documentType;

	/** 비공개 파일 저장소 식별자 */
	@Column(nullable = false, length = 500)
	private String storageKey;

	@Column(nullable = false, length = 255)
	private String originalFilename;

	@Column(length = 100)
	private String mimeType;

	/** null 이거나 0보다 큼 (chk_document_size) */
	private Long fileSizeBytes;

	private LocalDate issuedAt;

	/** issued_at 이후 (chk_document_period) */
	private LocalDate expiresAt;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private DocumentStatus status = DocumentStatus.PENDING;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "uploaded_by_user_id", nullable = false)
	private User uploadedByUser;

	@Column(nullable = false)
	private LocalDateTime uploadedAt;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "reviewed_by_user_id")
	private User reviewedByUser;

	private LocalDateTime reviewedAt;

	@Column(columnDefinition = "text")
	private String rejectionReason;
}
