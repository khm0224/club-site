package com.bootcamp.backend.recurring.entity;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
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
 * 정기 배송 회차 - recurring_shipment_runs (5-2). 칸 선언만, 생성은 P5.
 * 규칙 · 날짜당 1행 (ux_recurring_run_date) → 같은 날짜 중복 생성을 DB 가 막음.
 * 시각 · 대수는 생성할 때 확정한 값 (기본 규칙 + 날짜 예외). 나중에 규칙을 바꿔도 소급하지 않음.
 */
@Entity
@Table(name = "recurring_shipment_runs")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class RecurringShipmentRun {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long recurringRunId;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "recurring_id", nullable = false)
	private RecurringShipment recurring;

	@Column(nullable = false)
	private LocalDate serviceDate;

	/** 이 회차에서 만든 요청들의 shipments.group_id */
	@Column(nullable = false)
	private UUID groupId;

	/** 생성할 때 적용한 날짜 예외 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "source_exception_id")
	private RecurringShipmentException sourceException;

	@Column(nullable = false)
	private LocalTime plannedPickupTime;

	@Column(nullable = false)
	private Integer plannedVehicleCount;

	@Column(nullable = false, updatable = false)
	private LocalDateTime createdAt;

	/** 회차 만들기 (P5-2). 묶음 번호는 서버가 새로 정함. 시각 · 대수는 기본 규칙 + 날짜 예외를 적용한 확정값 */
	public static RecurringShipmentRun create(RecurringShipment recurring, LocalDate serviceDate,
			RecurringShipmentException sourceException, LocalTime plannedPickupTime, int plannedVehicleCount) {
		RecurringShipmentRun r = new RecurringShipmentRun();
		r.recurring = recurring;
		r.serviceDate = serviceDate;
		r.groupId = UUID.randomUUID();
		r.sourceException = sourceException;
		r.plannedPickupTime = plannedPickupTime;
		r.plannedVehicleCount = plannedVehicleCount;
		r.createdAt = LocalDateTime.now();
		return r;
	}
}
