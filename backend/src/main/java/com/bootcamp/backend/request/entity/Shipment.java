package com.bootcamp.backend.request.entity;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.user.entity.Company;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.vehicle.entity.VehicleType;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** 운송 요청 - shipments */
@Entity
@Table(name = "shipments", indexes = @Index(name = "idx_shipments_status", columnList = "status"))
@EntityListeners(AuditingEntityListener.class)
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Shipment {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long shipmentId;

	/** 요청을 등록한 사람 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "sender_user_id", nullable = false)
	private User senderUser;

	/** 회사 명의 요청이면 값이 있음 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "sender_company_id")
	private Company senderCompany;

	@Column(nullable = false)
	private String pickupAddress;

	@Column(nullable = false)
	private String deliveryAddress;

	@Column(length = 100)
	private String receiverName;

	@Column(length = 20)
	private String receiverPhone;

	@Column(nullable = false, length = 100)
	private String cargoType;

	@Column(precision = 10, scale = 2)
	private BigDecimal cargoWeight;

	@Enumerated(EnumType.STRING)
	@Column(length = 30)
	private VehicleType requiredVehicleType;

	@Column(precision = 5, scale = 2)
	private BigDecimal requiredTonnage;

	@Column(precision = 8, scale = 1)
	private BigDecimal distanceKm;

	/** 예상 요금(원). 서버(FeeCalculator)에서 계산해서 저장 */
	@Column(nullable = false)
	private int estimatedFee;

	private LocalDateTime pickupAt;

	private LocalDateTime deliveryDueAt;

	@Column(length = 500)
	private String memo;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private ShipmentStatus status;

	@CreatedDate
	@Column(nullable = false, updatable = false)
	private LocalDateTime requestedAt;

	@LastModifiedDate
	private LocalDateTime updatedAt;

	@Builder
	private Shipment(User senderUser, Company senderCompany, String pickupAddress, String deliveryAddress,
			String receiverName, String receiverPhone, String cargoType, BigDecimal cargoWeight,
			VehicleType requiredVehicleType, BigDecimal requiredTonnage, BigDecimal distanceKm, int estimatedFee,
			LocalDateTime pickupAt, LocalDateTime deliveryDueAt, String memo) {
		this.senderUser = senderUser;
		this.senderCompany = senderCompany;
		this.pickupAddress = pickupAddress;
		this.deliveryAddress = deliveryAddress;
		this.receiverName = receiverName;
		this.receiverPhone = receiverPhone;
		this.cargoType = cargoType;
		this.cargoWeight = cargoWeight;
		this.requiredVehicleType = requiredVehicleType;
		this.requiredTonnage = requiredTonnage;
		this.distanceKm = distanceKm;
		this.estimatedFee = estimatedFee;
		this.pickupAt = pickupAt;
		this.deliveryDueAt = deliveryDueAt;
		this.memo = memo;
		this.status = ShipmentStatus.REQUESTED;
	}

	// ===== 상태 변경 (DB.md "두 상태의 연결" 표) =====

	/** 기사 수락: REQUESTED → ASSIGNED */
	public void assign() {
		if (status != ShipmentStatus.REQUESTED) {
			throw BusinessException.conflict("이미 다른 기사가 수락한 요청입니다.");
		}
		status = ShipmentStatus.ASSIGNED;
	}

	/** 기사 출발: ASSIGNED → IN_TRANSIT */
	public void startTransit() {
		status = ShipmentStatus.IN_TRANSIT;
	}

	/** 하차 완료: IN_TRANSIT → COMPLETED */
	public void complete() {
		status = ShipmentStatus.COMPLETED;
	}

	/** 기사가 출발 전 취소: ASSIGNED → REQUESTED (다시 공개) */
	public void reopen() {
		status = ShipmentStatus.REQUESTED;
	}

	/** 회사가 취소: 기사를 기다리는 중일 때만 가능 */
	public void cancelByCompany() {
		if (status != ShipmentStatus.REQUESTED) {
			throw BusinessException.badRequest("배차 대기 중인 요청만 취소할 수 있습니다.");
		}
		status = ShipmentStatus.CANCELED;
	}

	public boolean isOwnedBy(Long userId) {
		return senderUser.getUserId().equals(userId);
	}
}
