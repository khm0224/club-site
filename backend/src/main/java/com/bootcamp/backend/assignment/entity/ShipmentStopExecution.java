package com.bootcamp.backend.assignment.entity;

import java.time.LocalDateTime;
import com.bootcamp.backend.common.exception.BusinessException;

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
 * 배차별 지점 진행 - shipment_stop_executions (5-3). 출발할 때 만들고 도착 · 완료를 기록 (P4-4 TripServiceImpl).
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

	/** 출발할 때 지점 하나의 진행 행 (STOP 이면 stop 필수, 아니면 NULL — chk_execution_stop) */
	public static ShipmentStopExecution of(ShipmentAssignment assignment, VisitRole role, ShipmentStop stop,
			LocalDateTime now) {
		ShipmentStopExecution e = new ShipmentStopExecution();
		e.shipmentAssignment = assignment;
		e.shipment = assignment.getShipment();
		e.visitRole = role;
		e.stop = role == VisitRole.STOP ? stop : null;
		e.createdAt = now;
		return e;
	}

	/** 도착 (한 번만) */
	public void arrive(User by, LocalDateTime now) {
		if (arrivedAt != null) {
			throw BusinessException.conflict("이미 도착 처리한 지점입니다.");
		}
		arrivedAt = now;
		recordedByUser = by;
	}

	/** 완료 (도착 뒤에만, 한 번만). 인수자 필수 여부는 서비스가 지점 종류로 검사 */
	public void complete(String receiverName, String memo, User by, LocalDateTime now) {
		if (arrivedAt == null) {
			throw BusinessException.conflict("도착 처리를 먼저 해 주세요.");
		}
		if (completedAt != null) {
			throw BusinessException.conflict("이미 완료한 지점입니다.");
		}
		completedAt = now.isBefore(arrivedAt) ? arrivedAt : now;
		this.receiverName = receiverName;
		this.memo = memo;
		recordedByUser = by;
	}
}
