package com.bootcamp.backend.settlement.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.settlement.entity.Settlement;
import com.bootcamp.backend.settlement.entity.SettlementStatus;

/**
 * 정산 1건 (기사 정산 내역 · 관리자 목록 공용, P6-1).
 * payeeName: 지급받는 사업체 이름, NULL 이면 기사 개인. driverName 은 관리자 목록용.
 */
public record SettlementResponse(
		Long settlementId,
		Long shipmentAssignmentId,
		Long shipmentId,
		String shipmentTitle,
		String driverName,
		String payeeName,
		BigDecimal fareAmount,
		BigDecimal commissionRate,
		BigDecimal commissionAmount,
		BigDecimal driverPayoutAmount,
		SettlementStatus status,
		String statusLabel,
		LocalDateTime createdAt,
		LocalDateTime confirmedAt,
		LocalDateTime paidAt,
		String holdReason,
		String cancelReason,
		/** fee 브랜치: 결제 방식 · 수금 상태 (관리자 목록에서 "입금 확인 → 지급" 순서를 보여 줌) */
		com.bootcamp.backend.request.entity.PaymentMethod paymentMethod,
		String paymentMethodLabel,
		com.bootcamp.backend.request.entity.PaymentStatus paymentStatus,
		String paymentStatusLabel,
		LocalDateTime chargePaidAt) {

	public static SettlementResponse from(Settlement st) {
		Shipment s = st.getShipment();
		String title = s.getTitle() != null && !s.getTitle().isBlank() ? s.getTitle()
				: s.getPickupSido() + " " + s.getPickupSigungu() + " → " + s.getDeliverySido() + " "
						+ s.getDeliverySigungu();
		return new SettlementResponse(st.getSettlementId(), st.getShipmentAssignment().getShipmentAssignmentId(),
				s.getShipmentId(), title, st.getDriver().getUser().getName(),
				st.getPayeeCompany() == null ? null : st.getPayeeCompany().getCompanyName(),
				st.getFareAmount(), st.getCommissionRate(), st.getCommissionAmount(), st.getDriverPayoutAmount(),
				st.getStatus(), st.getStatus().getLabel(), st.getCreatedAt(), st.getConfirmedAt(), st.getPaidAt(),
				st.getHoldReason(), st.getCancelReason(), s.getPaymentMethod(), s.getPaymentMethod().getLabel(),
				s.getPaymentStatus(), s.getPaymentStatus() == null ? "청구 전" : s.getPaymentStatus().getLabel(),
				s.getPaidAt());
	}

	/** 기사에게: 받을 돈(driverPayoutAmount)만. 운임 · 수수료는 비움 (fee 브랜치) */
	public SettlementResponse forDriver() {
		return new SettlementResponse(settlementId, shipmentAssignmentId, shipmentId, shipmentTitle, driverName,
				payeeName, null, null, null, driverPayoutAmount, status, statusLabel, createdAt, confirmedAt, paidAt,
				holdReason, cancelReason, paymentMethod, paymentMethodLabel, null, null, null);
	}
}
