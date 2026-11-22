package com.bootcamp.backend.assignment.entity;

import java.time.LocalDateTime;

import org.hibernate.annotations.ColumnDefault;

import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.entity.User;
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
 * 운송 지원서 - shipment_applications (ver18). P0 은 칸 선언만, 지원 · 철회 · 선정 · 거절 로직은 P3.
 * 다시 지원하면 새 행 (예전 행은 고치지 않음). 진행 중(PENDING · SELECTED)은 요청 · 기사당 1건 (ux_application_one_active).
 * DB 규칙: SELECTED · CANCELLED 는 차량 필수, CANCELLED ⇔ cancelled_at, WITHDRAWN ⇔ withdrawn_at.
 */
@Entity
@Table(name = "shipment_applications")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ShipmentApplication {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long shipmentApplicationId;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "shipment_id", nullable = false)
	private Shipment shipment;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "driver_id", nullable = false)
	private Driver driver;

	/** 개인 차량으로 지원하면 지정. 회사 차량은 선정 때 지정 가능 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "vehicle_id")
	private Vehicle vehicle;

    @Enumerated(EnumType.STRING)
    @Column(name="vehicle_usage_type",length=20)
    private VehicleUsageType vehicleUsageType;

    public void chooseVehicleUsage(VehicleUsageType usage) { this.vehicleUsageType=usage; }

	@Column(columnDefinition = "text")
	private String message;

	@Enumerated(EnumType.STRING)
	@ColumnDefault("'PENDING'")
	@Column(nullable = false, length = 20)
	private ShipmentApplicationStatus status;

	@Column(nullable = false)
	private LocalDateTime appliedAt;

	/** 선정 · 거절한 사람 (화주 · 회사 담당자) */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "reviewed_by_user_id")
	private User reviewedByUser;

	private LocalDateTime reviewedAt;

	@Column(columnDefinition = "text")
	private String rejectionReason;

	private LocalDateTime withdrawnAt;

	private LocalDateTime cancelledAt;

	private LocalDateTime updatedAt;

	/**
	 * P3-3 지원: 항상 새 행 (예전 행은 고치지 않음). PENDING, applied_at = now.
	 * vehicle = 기사가 고른 차 (검사 통과한 것) 또는 null, message = 이미 다듬은 값 (null 가능).
	 */
	public static ShipmentApplication apply(Shipment shipment, Driver driver, Vehicle vehicleOrNull, String message,
			LocalDateTime now) {
		ShipmentApplication a = new ShipmentApplication();
		a.shipment = shipment;
		a.driver = driver;
		a.vehicle = vehicleOrNull;
		a.message = message;
		a.status = ShipmentApplicationStatus.PENDING;
		a.appliedAt = now;
		return a;
	}

	/** 탈퇴(S6)가 부르는 철회 (시계 없이 지금). P3-3 철회 API 는 withdraw(now) */
	public void withdraw() {
		withdraw(LocalDateTime.now());
	}

	/** 기사 철회: PENDING → WITHDRAWN (WITHDRAWN ⇔ withdrawn_at) */
	public void withdraw(LocalDateTime now) {
		requirePending("철회");
		this.status = ShipmentApplicationStatus.WITHDRAWN;
		this.withdrawnAt = now;
		this.updatedAt = now;
	}

	/**
	 * P3-4 묶음 선정: 지원서가 걸린 행이 이미 배차됐으면 남은 행으로 옮김 (같은 묶음 안에서만, PENDING 일 때만).
	 * 배차 복합 FK (지원서, 요청, 기사, 차량) 때문에 배차 INSERT 전에 이 변경이 DB 에 들어가야 함 (AssignmentCreator 가 flush)
	 */
	public void moveTo(Shipment openRow) {
		requirePending("옮기기");
		if (shipment.getGroupId() == null || !shipment.getGroupId().equals(openRow.getGroupId())) {
			throw new IllegalStateException("같은 묶음의 행으로만 옮길 수 있습니다.");
		}
		this.shipment = openRow;
	}

	/** P3-4 선정: PENDING → SELECTED + 확정 차량 (chk_selected_application_vehicle) + 검토자 */
	public void select(Vehicle confirmed, User reviewer, LocalDateTime now) {
		requirePending("선정");
		this.vehicle = java.util.Objects.requireNonNull(confirmed, "선정에는 차량이 필요합니다.");
		this.status = ShipmentApplicationStatus.SELECTED;
		review(reviewer, now);
	}

	/** P3-4 거절 (화주 직접 · 다른 기사 선정으로 자동): PENDING → REJECTED + 사유 + 검토자 */
	public void reject(String reason, User reviewer, LocalDateTime now) {
		requirePending("거절");
		this.status = ShipmentApplicationStatus.REJECTED;
		this.rejectionReason = reason;
		review(reviewer, now);
	}

	/**
	 * 선정으로 만든 배차가 끝남 (P3-5 기사 거절 · P3-6 배차 취소): SELECTED → CANCELLED + cancelled_at (chk_application_cancelled_at).
	 * 확정 차량은 그대로 둠 (CANCELLED 도 차량 필수, chk_selected_application_vehicle). 같은 기사가 다시 가려면 새 지원서
	 */
	public void cancel(LocalDateTime now) {
		if (status != ShipmentApplicationStatus.SELECTED) {
			throw new IllegalStateException("선정된 지원서만 취소할 수 있습니다.");
		}
		this.status = ShipmentApplicationStatus.CANCELLED;
		this.cancelledAt = now;
		this.updatedAt = now;
	}

	private void review(User reviewer, LocalDateTime now) {
		this.reviewedByUser = reviewer;
		this.reviewedAt = now;
		this.updatedAt = now;
	}

	private void requirePending(String action) {
		if (status != ShipmentApplicationStatus.PENDING) {
			throw new IllegalStateException("검토 중인 지원서만 " + action + "할 수 있습니다.");
		}
	}
}
