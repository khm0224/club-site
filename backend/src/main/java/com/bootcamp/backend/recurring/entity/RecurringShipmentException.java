package com.bootcamp.backend.recurring.entity;

import java.time.LocalDate;
import java.time.LocalTime;

import com.bootcamp.backend.common.entity.BaseTimeEntity;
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
 * 정기 배송 날짜 예외 - recurring_shipment_exceptions (5-2). 칸 선언만, 등록은 P5.
 * SKIP = 그 날 쉼 (시각 · 대수 NULL), EXTRA = 반복 요일 밖 추가 운행, OVERRIDE = 그 날 시각이나 대수 변경.
 * 규칙 · 날짜당 1건 (ux_recurring_exception_date). NULL 인 시각 · 대수는 규칙 값을 씀.
 */
@Entity
@Table(name = "recurring_shipment_exceptions")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class RecurringShipmentException extends BaseTimeEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long exceptionId;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "recurring_id", nullable = false)
	private RecurringShipment recurring;

	@Column(nullable = false)
	private LocalDate serviceDate;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private RecurringExceptionType exceptionType;

	/** NULL = 규칙의 상차 시각 */
	private LocalTime pickupTime;

	/** NULL = 규칙의 차량 대수 */
	private Integer vehicleCount;

	@Column(columnDefinition = "text")
	private String reason;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "created_by_user_id")
	private User createdByUser;

	/** 날짜 예외 만들기 (P5-3). 종류별 시각 · 대수 규칙(SKIP 은 둘 다 없음, OVERRIDE 는 하나 이상)은 서비스가 먼저 검사 (DB chk_exception_*) */
	public static RecurringShipmentException create(RecurringShipment recurring, LocalDate serviceDate,
			RecurringExceptionType exceptionType, LocalTime pickupTime, Integer vehicleCount, String reason,
			User createdByUser) {
		RecurringShipmentException e = new RecurringShipmentException();
		e.recurring = recurring;
		e.serviceDate = serviceDate;
		e.exceptionType = exceptionType;
		e.pickupTime = pickupTime;
		e.vehicleCount = vehicleCount;
		e.reason = reason;
		e.createdByUser = createdByUser;
		return e;
	}
}
