package com.bootcamp.backend.recurring.entity;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

import org.hibernate.annotations.ColumnDefault;

import com.bootcamp.backend.common.entity.BaseTimeEntity;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.user.entity.Driver;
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
 * 정기 배송 규칙 - recurring_shipments (5-2). 칸 선언만, 규칙 등록 · 자동 생성은 P5.
 * 원본 요청(template)을 복사해 매일 3일 뒤 운송을 만듦. 1-5 확인 시각 · 문구 버전은 자동 생성 요청에 복사.
 * repeat_days = MON,TUE,... 쉼표 연결 (정규 순서 · 중복 없이 서버가 저장, chk_recurring_days).
 */
@Entity
@Table(name = "recurring_shipments")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class RecurringShipment extends BaseTimeEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long recurringId;

	/** 원본 요청 (보존) */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "template_shipment_id", nullable = false)
	private Shipment templateShipment;

	@Column(nullable = false, length = 27)
	private String repeatDays;

	@Column(nullable = false)
	private LocalTime pickupTime;

	@Column(nullable = false)
	private LocalDate startDate;

	@Column(nullable = false)
	private LocalDate endDate;

	@ColumnDefault("1")
	@Column(nullable = false)
	private Integer vehicleCount;

	/** 우선 제안할 기사 (없으면 바로 공개) */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "preferred_driver_id")
	private Driver preferredDriver;

	@Enumerated(EnumType.STRING)
	@ColumnDefault("'ACTIVE'")
	@Column(nullable = false, length = 20)
	private RecurringStatus status;

	/** 규칙을 만든 사람 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "created_by_user_id", nullable = false)
	private User createdByUser;

	/** "취급 불가 화물 아님" 체크 시각 (1-5) */
	@Column(nullable = false)
	private LocalDateTime excludedCargoConfirmedAt;

	@Column(nullable = false, length = 20)
	private String excludedCargoNoticeVersion;

	/** 새 규칙 (ACTIVE). 입력 검사는 서비스가 먼저 하고, DB CHECK 가 마지막 방어선. repeatDays 는 RecurringDays.normalize 결과 */
	public static RecurringShipment create(Shipment template, String repeatDays, LocalTime pickupTime,
			LocalDate startDate, LocalDate endDate, int vehicleCount, Driver preferredDriver, User createdByUser,
			String excludedCargoNoticeVersion) {
		RecurringShipment r = new RecurringShipment();
		r.templateShipment = template;
		r.repeatDays = repeatDays;
		r.pickupTime = pickupTime;
		r.startDate = startDate;
		r.endDate = endDate;
		r.vehicleCount = vehicleCount;
		r.preferredDriver = preferredDriver;
		r.status = RecurringStatus.ACTIVE;
		r.createdByUser = createdByUser;
		r.excludedCargoConfirmedAt = LocalDateTime.now();
		r.excludedCargoNoticeVersion = excludedCargoNoticeVersion;
		return r;
	}

	/** 앞으로 만들 회차의 조건 변경. 이미 만든 회차는 만들 때의 값(스냅샷)을 그대로 둠 */
	public void changeSchedule(String repeatDays, LocalTime pickupTime, LocalDate startDate, LocalDate endDate,
			int vehicleCount, Driver preferredDriver) {
		this.repeatDays = repeatDays;
		this.pickupTime = pickupTime;
		this.startDate = startDate;
		this.endDate = endDate;
		this.vehicleCount = vehicleCount;
		this.preferredDriver = preferredDriver;
	}

	/** 우선 기사가 탈퇴하는 등으로 지정이 의미 없어짐 → 우선 기사 없는 규칙으로 (이후 요청은 바로 공개) */
	public void clearPreferredDriver() {
		this.preferredDriver = null;
	}

	public void pause() {
		this.status = RecurringStatus.PAUSED;
	}

	public void resume() {
		this.status = RecurringStatus.ACTIVE;
	}

	/** 종료는 되돌릴 수 없음 */
	public void end() {
		this.status = RecurringStatus.ENDED;
	}

	public boolean isActive() {
		return status == RecurringStatus.ACTIVE;
	}

	public boolean isEnded() {
		return status == RecurringStatus.ENDED;
	}

	public boolean isOwnedBy(Long userId) {
		return createdByUser.getUserId().equals(userId);
	}
}
