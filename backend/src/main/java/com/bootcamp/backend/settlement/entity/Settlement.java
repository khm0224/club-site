package com.bootcamp.backend.settlement.entity;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;

import org.hibernate.annotations.ColumnDefault;

import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.common.entity.BaseTimeEntity;
import com.bootcamp.backend.common.exception.BusinessException;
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
 * 정산 - settlements (4-2 B2). 화주 완료 확인 때 생성, 관리자가 확정 · 지급 · 보류 · 취소 (P6-1, SettlementServiceImpl).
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

	/**
	 * 화주 완료 확인(배차 COMPLETED) 때 만드는 정산 1건 (PENDING, P6-1).
	 * fare = 합의 운임, 없으면 예상 운임. 수수료는 원 단위 반올림, 기사 지급액 = 운임 - 수수료 (chk_settlement_sum).
	 * 지급받는 곳 = 배차의 운송 사업체, 없으면 기사 개인 (payeeCompany NULL).
	 */
	public static Settlement pending(ShipmentAssignment assignment, BigDecimal commissionRate) {
		Shipment s = assignment.getShipment();
		Settlement st = new Settlement();
		st.shipmentAssignment = assignment;
		st.shipment = s;
		st.driver = assignment.getDriver();
		st.payeeCompany = assignment.getCarrierCompany();
		st.commissionRate = commissionRate;
		st.status = SettlementStatus.PENDING;
		st.applyFare(s.getAgreedFare() != null ? s.getAgreedFare() : s.getEstimatedFare());
		return st;
	}

	/** 금액 수정: 확정 전(PENDING · ON_HOLD)만. 수수료율은 처음 저장한 값 그대로 */
	public void changeFare(BigDecimal fare) {
		if (status != SettlementStatus.PENDING && status != SettlementStatus.ON_HOLD) {
			throw BusinessException.conflict("확정된 정산은 금액을 바꿀 수 없습니다. (현재: " + status.getLabel() + ")");
		}
		applyFare(fare);
	}

	/** 확정: PENDING · ON_HOLD → CONFIRMED */
	public void confirm(LocalDateTime now) {
		require("확정", SettlementStatus.PENDING, SettlementStatus.ON_HOLD);
		status = SettlementStatus.CONFIRMED;
		confirmedAt = now;
		holdReason = null;
	}

	/** 지급: CONFIRMED → PAID (지급 시각 ≥ 확정 시각) */
	public void pay(LocalDateTime now) {
		require("지급", SettlementStatus.CONFIRMED);
		status = SettlementStatus.PAID;
		paidAt = now.isBefore(confirmedAt) ? confirmedAt : now;
	}

	/** 보류: PENDING · CONFIRMED → ON_HOLD (사유 필수). 확정했다가 보류하면 다시 확정해야 지급 가능 */
	public void hold(String reason) {
		require("보류", SettlementStatus.PENDING, SettlementStatus.CONFIRMED);
		status = SettlementStatus.ON_HOLD;
		confirmedAt = null;
		holdReason = requireReason(reason);
	}

	/** 취소: 지급 전(PENDING · CONFIRMED · ON_HOLD) → CANCELLED (사유 필수) */
	public void cancel(String reason) {
		require("취소", SettlementStatus.PENDING, SettlementStatus.CONFIRMED, SettlementStatus.ON_HOLD);
		status = SettlementStatus.CANCELLED;
		cancelReason = requireReason(reason);
	}

	private void applyFare(BigDecimal fare) {
		if (fare == null || fare.signum() < 0) {
			throw BusinessException.badRequest("운임은 0원 이상이어야 합니다.");
		}
		fareAmount = fare.setScale(2, RoundingMode.HALF_UP);
		commissionAmount = fareAmount.multiply(commissionRate).setScale(0, RoundingMode.HALF_UP).setScale(2);
		driverPayoutAmount = fareAmount.subtract(commissionAmount);
	}

	private void require(String action, SettlementStatus... allowed) {
		for (SettlementStatus a : allowed) {
			if (status == a) {
				return;
			}
		}
		throw BusinessException.conflict("'" + status.getLabel() + "' 상태의 정산은 " + action + "할 수 없습니다.");
	}

	private static String requireReason(String reason) {
		if (reason == null || reason.isBlank()) {
			throw BusinessException.badRequest("사유를 입력해 주세요.");
		}
		return reason.trim();
	}
}
