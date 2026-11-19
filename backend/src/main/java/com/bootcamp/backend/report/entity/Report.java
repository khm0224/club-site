package com.bootcamp.backend.report.entity;

import java.time.LocalDateTime;

import org.hibernate.annotations.ColumnDefault;

import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.user.entity.User;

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
 * 신고 - reports (3차 01 C1, ver19 V3). 운송 1건(배차)에 대해 상대를 신고.
 * 신고당하는 사람은 화면이 보내지 않고 서버가 그 배차의 상대방으로 채움 (02 SD4).
 * 같은 배차를 한 사람이 1번만 (ux_report_once). 신고 글 · 관리자 메모(adminMemo)는 관리자만 봄.
 * 접수(RECEIVED)만 이 단계에서 만들고, 검토 · 처리 · 기각은 관리자 단계(②)에서.
 */
@Entity
@Table(name = "reports")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Report {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long reportId;

	/** 신고한 사람 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "reporter_user_id", nullable = false)
	private User reporterUser;

	/** 신고당한 사람 (서버가 배차의 상대방으로 채움) */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "reported_user_id", nullable = false)
	private User reportedUser;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "shipment_id", nullable = false)
	private Shipment shipment;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "shipment_assignment_id", nullable = false)
	private ShipmentAssignment shipmentAssignment;

	@Enumerated(EnumType.STRING)
	@Column(name = "reason_code", nullable = false, length = 30)
	private ReportReason reasonCode;

	@Column(nullable = false, columnDefinition = "text")
	private String description;

	@Enumerated(EnumType.STRING)
	@ColumnDefault("'RECEIVED'")
	@Column(nullable = false, length = 20)
	private ReportStatus status;

	/** 관리자만 보는 메모 (신고한 사람 · 신고당한 사람에게 내려 주지 않음) */
	@Column(columnDefinition = "text")
	private String adminMemo;

	/** 처리한 관리자 (처리함 · 기각일 때만) */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "handled_by_user_id")
	private User handledByUser;

	private LocalDateTime handledAt;

	@Column(nullable = false, updatable = false)
	private LocalDateTime createdAt;

	/** 검토 시작: 접수 → 검토 중. 처리자 · 시각은 처리(기각 · 조치)할 때 남김 (chk_report_handled) */
	public void startReview() {
		if (status != ReportStatus.RECEIVED) {
			throw BusinessException.conflict("이미 검토를 시작했거나 처리한 신고입니다.");
		}
		status = ReportStatus.IN_REVIEW;
	}

	/** 기각: 사유(admin_memo)와 처리자 · 시각을 꼭 남김 (02 SD5) */
	public void dismiss(User admin, String memo, LocalDateTime now) {
		requireOpen();
		status = ReportStatus.DISMISSED;
		handle(admin, memo, now);
	}

	/** 조치함 (경고 · 정지를 줬을 때). 메모는 선택 */
	public void actionTaken(User admin, String memo, LocalDateTime now) {
		requireOpen();
		status = ReportStatus.ACTION_TAKEN;
		handle(admin, memo, now);
	}

	private void requireOpen() {
		if (status == ReportStatus.ACTION_TAKEN || status == ReportStatus.DISMISSED) {
			throw BusinessException.conflict("이미 처리한 신고입니다.");
		}
	}

	private void handle(User admin, String memo, LocalDateTime now) {
		this.handledByUser = admin;
		this.handledAt = now;
		this.adminMemo = memo == null || memo.isBlank() ? null : memo.trim();
	}

	/** 접수된 신고 1건. 당사자 · 기간 · 횟수 검사는 ReportServiceImpl 이 먼저 함 */
	public static Report received(ShipmentAssignment assignment, User reporter, User reported, ReportReason reason,
			String description, LocalDateTime now) {
		Report r = new Report();
		r.shipmentAssignment = assignment;
		r.shipment = assignment.getShipment();
		r.reporterUser = reporter;
		r.reportedUser = reported;
		r.reasonCode = reason;
		r.description = description;
		r.status = ReportStatus.RECEIVED;
		r.createdAt = now;
		return r;
	}
}
