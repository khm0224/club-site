package com.bootcamp.backend.report.entity;

import java.time.LocalDateTime;

import com.bootcamp.backend.common.exception.BusinessException;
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
 * 제재 - user_sanctions (3차 01 C1, ver19 V4). 경고 · 일시 정지 · 영구 정지. 줄을 지우거나 고치지 않고 취소는 revoked_* 칸으로 (02 SD5).
 * 신고 없이 관리자가 직접 줄 수도 있음 (report 가 NULL). "지금 정지 중인가"는 이 테이블의 유효한 줄로 판단하고 users.status 는 영구 정지 때만 바꿈.
 * 테이블 16칸을 모두 매핑해 둠 (일시 정지 · 영구 정지 · 이의 제기는 다음 단계에서 이 엔티티를 그대로 씀).
 */
@Entity
@Table(name = "user_sanctions")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class UserSanction {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long sanctionId;

	/** 제재 받는 사람 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "user_id", nullable = false)
	private User user;

	/** 근거 신고 (없으면 NULL) */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "report_id")
	private Report report;

	@Enumerated(EnumType.STRING)
	@Column(name = "sanction_type", nullable = false, length = 20)
	private SanctionType sanctionType;

	/** 당사자에게 보여 주는 사유 (신고한 사람 · 신고 글은 넣지 않음) */
	@Column(nullable = false, columnDefinition = "text")
	private String reason;

	@Column(nullable = false)
	private LocalDateTime startsAt;

	/** 일시 정지만 있음 (끝나는 시각). 기간이 끝나면 저절로 풀림 */
	private LocalDateTime endsAt;

	/** 제재한 관리자 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "created_by_user_id", nullable = false)
	private User createdByUser;

	@Column(nullable = false, updatable = false)
	private LocalDateTime createdAt;

	/** NULL = 유효 */
	private LocalDateTime revokedAt;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "revoked_by_user_id")
	private User revokedByUser;

	@Column(columnDefinition = "text")
	private String revokeReason;

	/** 이의 제기 (제재 1건에 1번, C2) */
	@Column(columnDefinition = "text")
	private String appealText;

	private LocalDateTime appealedAt;

	@Column(columnDefinition = "text")
	private String appealReply;

	private LocalDateTime appealRepliedAt;

	/** 일시 정지: 지금부터 days 일 동안 새 일(요청 등록 · 지원 · 수락)을 막음. 하던 운송 · 정산은 그대로 */
	public static UserSanction suspension(User user, Report report, String reason, User admin, LocalDateTime now,
			int days) {
		UserSanction s = warning(user, report, reason, admin, now);
		s.sanctionType = SanctionType.SUSPENSION;
		s.endsAt = now.plusDays(days);
		return s;
	}

	/** 영구 정지: 끝나는 시각 없음. 계정 상태 · 토큰은 부르는 쪽이 User.ban() 으로 같이 바꿈 */
	public static UserSanction ban(User user, Report report, String reason, User admin, LocalDateTime now) {
		UserSanction s = warning(user, report, reason, admin, now);
		s.sanctionType = SanctionType.BAN;
		return s;
	}

	/** 제재 취소: 줄을 지우지 않고 취소한 관리자 · 시각 · 사유를 남김 (02 SD5). 이미 취소했으면 409 */
	public void revoke(User admin, String reason, LocalDateTime now) {
		if (revokedAt != null) {
			throw BusinessException.conflict("이미 취소한 제재입니다.");
		}
		this.revokedAt = now;
		this.revokedByUser = admin;
		this.revokeReason = reason.trim();
	}

	/**
	 * 이의 제기 (C2): 제재 1건에 1번. 취소된 제재 · 영구 정지(로그인이 안 되므로 못 씀)는 안 됨.
	 * 기간이 끝난 일시 정지 · 경고는 기록이라 낼 수 있음
	 */
	public boolean canAppeal() {
		return revokedAt == null && appealedAt == null && sanctionType != SanctionType.BAN;
	}

	public void appeal(String text, LocalDateTime now) {
		if (appealedAt != null) {
			throw BusinessException.conflict("이미 이의를 제기했습니다. 제재 1건에 한 번만 낼 수 있습니다.");
		}
		if (revokedAt != null) {
			throw BusinessException.conflict("이미 취소된 제재입니다.");
		}
		if (sanctionType == SanctionType.BAN) {
			throw BusinessException.conflict("영구 정지는 이의 제기를 쓸 수 없습니다.");
		}
		this.appealText = text.trim();
		this.appealedAt = now;
	}

	/** 이의 제기에 대한 답: 이의 제기가 있고 아직 답하지 않았을 때만, 한 번 */
	public void replyToAppeal(String reply, LocalDateTime now) {
		if (appealedAt == null) {
			throw BusinessException.conflict("이의 제기가 없는 제재입니다.");
		}
		if (appealRepliedAt != null) {
			throw BusinessException.conflict("이미 답한 이의 제기입니다.");
		}
		this.appealReply = reply.trim();
		this.appealRepliedAt = now;
	}

	/** 지금 효력이 있는가: 일시 정지 · 영구 정지만 (경고는 기록일 뿐). 취소했거나 기간이 끝났으면 아님 */
	public boolean isActiveAt(LocalDateTime now) {
		return sanctionType != SanctionType.WARNING && revokedAt == null && !startsAt.isAfter(now)
				&& (endsAt == null || endsAt.isAfter(now));
	}

	/** 경고: 알림 + 기록만. 끝나는 시각 없음 */
	public static UserSanction warning(User user, Report report, String reason, User admin, LocalDateTime now) {
		UserSanction s = new UserSanction();
		s.user = user;
		s.report = report;
		s.sanctionType = SanctionType.WARNING;
		s.reason = reason;
		s.startsAt = now;
		s.createdByUser = admin;
		s.createdAt = now;
		return s;
	}
}
