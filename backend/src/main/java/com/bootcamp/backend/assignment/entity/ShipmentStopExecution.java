package com.bootcamp.backend.assignment.entity;

import java.time.LocalDateTime;

import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStop;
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
 * 배차별 지점 진행 - shipment_stop_executions (5-3). 칸 선언만, 도착 · 완료 기록은 P4.
 * 재배차하면 예전 배차의 행은 그대로 두고 새 배차의 행을 만듦.
 * DB 규칙: STOP 일 때만 stop 있음, 완료는 도착 뒤, 최종 하차 완료는 인수자 이름 필수 (chk_execution_*).
 * 배차당 PICKUP · DELIVERY 각 1행, 경유지별 1행 (부분 UNIQUE).
 */
@Entity
@Table(name = "shipment_stop_executions")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ShipmentStopExecution {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long stopExecutionId;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "shipment_assignment_id", nullable = false)
	private ShipmentAssignment shipmentAssignment;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "shipment_id", nullable = false)
	private Shipment shipment;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private VisitRole visitRole;

	/** STOP 일 때 경유지. 최초 상차 / 최종 하차는 NULL */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "stop_id")
	private ShipmentStop stop;

	private LocalDateTime arrivedAt;

	private LocalDateTime completedAt;

	/** 인수자 이름 (최종 하차 완료 시 필수) */
	@Column(length = 100)
	private String receiverName;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "recorded_by_user_id")
	private User recordedByUser;

	@Column(columnDefinition = "text")
	private String memo;

	@Column(nullable = false, updatable = false)
	private LocalDateTime createdAt;
}
