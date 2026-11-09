package com.bootcamp.backend.history.entity;

import java.time.LocalDateTime;

import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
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
 * 운송 상태 변경 이력 - shipment_status_histories (4-2 B1).
 * 추가만 함: 수정 메서드(setter)를 두지 않고, 만드는 길은 StatusHistoryService.record 하나.
 */
@Entity
@Table(name = "shipment_status_histories")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ShipmentStatusHistory {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long historyId;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private HistoryTargetType targetType;

	/** 배차 이력도 요청 번호로 함께 조회 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "shipment_id", nullable = false, updatable = false)
	private Shipment shipment;

	/** ASSIGNMENT 일 때 필수, SHIPMENT 일 때 NULL (chk_history_target) */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "shipment_assignment_id", updatable = false)
	private ShipmentAssignment shipmentAssignment;

	/** NULL = 처음 생성 */
	@Column(length = 30, updatable = false)
	private String fromStatus;

	@Column(nullable = false, length = 30, updatable = false)
	private String toStatus;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20, updatable = false)
	private ChangedByType changedByType;

	/** USER 일 때 필수, SYSTEM 일 때 NULL (chk_history_changed_by) */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "changed_by_user_id", updatable = false)
	private User changedByUser;

	/** CANCELLED · REJECTED 는 필수 (chk_history_cancel_reason) */
	@Column(columnDefinition = "text", updatable = false)
	private String reason;

	@Column(nullable = false, updatable = false)
	private LocalDateTime changedAt;

	/** StatusHistoryService.record 에서만 부릅니다. changedBy = null 이면 SYSTEM (스케줄러 · 자동 처리) */
	public static ShipmentStatusHistory of(HistoryTargetType targetType, Shipment shipment,
			ShipmentAssignment assignment, String fromStatus, String toStatus, User changedBy, String reason) {
		ShipmentStatusHistory h = new ShipmentStatusHistory();
		h.targetType = targetType;
		h.shipment = shipment;
		h.shipmentAssignment = assignment;
		h.fromStatus = fromStatus;
		h.toStatus = toStatus;
		h.changedByType = changedBy == null ? ChangedByType.SYSTEM : ChangedByType.USER;
		h.changedByUser = changedBy;
		h.reason = reason;
		h.changedAt = LocalDateTime.now();
		return h;
	}
}
