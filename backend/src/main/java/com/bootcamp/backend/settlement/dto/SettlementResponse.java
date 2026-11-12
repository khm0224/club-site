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
		String cancelReason) {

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
				st.getHoldReason(), st.getCancelReason());
	}
}
