package com.bootcamp.backend.assignment.entity;

import java.time.LocalDateTime;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.user.entity.Driver;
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
 * 배차 · 운송 진행 - dispatches
 * 기사가 수락하면 1행이 생기고, 단계가 바뀔 때마다 status 와 시각 컬럼을 업데이트합니다.
 * 상태를 바꾸는 메서드는 연결된 shipments.status 도 같은 트랜잭션에서 함께 바꿉니다.
 */
@Entity
@Table(name = "dispatches")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Dispatch {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long dispatchId;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "shipment_id", nullable = false)
	private Shipment shipment;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "driver_id", nullable = false)
	private Driver driver;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "vehicle_id")
	private Vehicle vehicle;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private DispatchStatus status;

	@Column(nullable = false)
	private LocalDateTime acceptedAt;
	private LocalDateTime departedAt;
	private LocalDateTime pickedUpAt;
	private LocalDateTime completedAt;
	private LocalDateTime canceledAt;

	/** 수락: dispatches INSERT(ASSIGNED) + shipments REQUESTED → ASSIGNED */
	public static Dispatch accept(Shipment shipment, Driver driver, Vehicle vehicle) {
		shipment.assign();
		Dispatch d = new Dispatch();
		d.shipment = shipment;
		d.driver = driver;
		d.vehicle = vehicle;
		d.status = DispatchStatus.ASSIGNED;
		d.acceptedAt = LocalDateTime.now();
		return d;
	}

	/** 출발: ASSIGNED → DEPARTED, shipments → IN_TRANSIT */
	public void depart() {
		requireStatus(DispatchStatus.ASSIGNED, "출발");
		status = DispatchStatus.DEPARTED;
		departedAt = LocalDateTime.now();
		shipment.startTransit();
	}

	/** 상차 완료: DEPARTED → PICKED_UP (shipments 는 IN_TRANSIT 유지) */
	public void pickUp() {
		requireStatus(DispatchStatus.DEPARTED, "상차 완료");
		status = DispatchStatus.PICKED_UP;
		pickedUpAt = LocalDateTime.now();
	}

	/** 하차 완료: PICKED_UP → COMPLETED, shipments → COMPLETED */
	public void complete() {
		requireStatus(DispatchStatus.PICKED_UP, "하차 완료");
		status = DispatchStatus.COMPLETED;
		completedAt = LocalDateTime.now();
		shipment.complete();
	}

	/** 출발 전 취소: ASSIGNED → CANCELED, shipments → REQUESTED (다시 공개) */
	public void cancel() {
		if (status != DispatchStatus.ASSIGNED) {
			throw BusinessException.badRequest("출발 전에만 취소할 수 있습니다.");
		}
		status = DispatchStatus.CANCELED;
		canceledAt = LocalDateTime.now();
		shipment.reopen();
	}

	public boolean isDrivenBy(Long userId) {
		return driver.getUser().getUserId().equals(userId);
	}

	private void requireStatus(DispatchStatus expected, String action) {
		if (status != expected) {
			throw BusinessException.badRequest(
					"'" + action + "'은(는) '" + expected.getLabel() + "' 상태에서만 할 수 있습니다. (현재: " + status.getLabel() + ")");
		}
	}
}
