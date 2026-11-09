package com.bootcamp.backend.settlement.entity;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import org.hibernate.annotations.ColumnDefault;

import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.common.entity.BaseTimeEntity;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.user.entity.Company;
import com.bootcamp.backend.user.entity.Driver;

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
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * 정산 - settlements (4-2 B2). 칸 선언만, 정산 생성 · 확정 · 지급은 P6.
 * 배차 1건 = 정산 1건. 운임 = 수수료 + 기사 지급액 (chk_settlement_sum), 수수료율은 정산 당시 값.
 * PENDING → CONFIRMED → PAID. ON_HOLD · CANCELLED 는 사유 필수.
 */
@Entity
@Table(name = "settlements")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Settlement extends BaseTimeEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long settlementId;

	@OneToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "shipment_assignment_id", nullable = false, unique = true)
	private ShipmentAssignment shipmentAssignment;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "shipment_id", nullable = false)
	private Shipment shipment;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "driver_id", nullable = false)
	private Driver driver;

	/** 지급받는 사업체 (운송사 · 기사 개인사업체). NULL = 기사 개인에게 지급 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "payee_company_id")
	private Company payeeCompany;

	/** 이 트럭의 운임 (화주가 내는 금액) */
	@Column(nullable = false, precision = 12, scale = 2)
	private BigDecimal fareAmount;

	/** 예: 0.0500 = 5% */
	@Column(nullable = false, precision = 5, scale = 4)
	private BigDecimal commissionRate;

	@Column(nullable = false, precision = 12, scale = 2)
	private BigDecimal commissionAmount;

	@Column(nullable = false, precision = 12, scale = 2)
	private BigDecimal driverPayoutAmount;

	@Enumerated(EnumType.STRING)
	@ColumnDefault("'PENDING'")
	@Column(nullable = false, length = 20)
	private SettlementStatus status;

	private LocalDateTime confirmedAt;

	private LocalDateTime paidAt;

	@Column(columnDefinition = "text")
	private String holdReason;

	@Column(columnDefinition = "text")
	private String cancelReason;
}
