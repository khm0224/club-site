package com.bootcamp.backend.assignment.entity;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentCargoItem;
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
 * 화물 작업 - shipment_cargo_operations (5-3). 지점 완료 때 실제 상 · 하차 양을 기록 (P4-4).
 * 지점 진행 1건 · 화물 항목 1개 · 상차/하차 1종류당 1행 (ux_cargo_operation_once). 나눠서 실으면 같은 행에 누적.
 */
@Entity
@Table(name = "shipment_cargo_operations")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ShipmentCargoOperation {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long cargoOperationId;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "stop_execution_id", nullable = false)
	private ShipmentStopExecution stopExecution;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "cargo_item_id", nullable = false)
	private ShipmentCargoItem cargoItem;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "shipment_id", nullable = false)
	private Shipment shipment;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private CargoOperationType operationType;

	@Column(nullable = false, precision = 10, scale = 2)
	private BigDecimal weightKg;

	@Column(nullable = false)
	private Integer quantity;

	@Column(nullable = false)
	private LocalDateTime performedAt;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "performed_by_user_id")
	private User performedByUser;

	@Column(columnDefinition = "text")
	private String memo;

	public static ShipmentCargoOperation of(ShipmentStopExecution execution, ShipmentCargoItem cargoItem,
			CargoOperationType type, BigDecimal weightKg, int quantity, User by, LocalDateTime now, String memo) {
		ShipmentCargoOperation o = new ShipmentCargoOperation();
		o.stopExecution = execution;
		o.cargoItem = cargoItem;
		o.shipment = execution.getShipment();
		o.operationType = type;
		o.weightKg = weightKg;
		o.quantity = quantity;
		o.performedAt = now;
		o.performedByUser = by;
		o.memo = memo;
		return o;
	}
}
