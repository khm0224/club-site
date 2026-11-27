package com.bootcamp.backend.settlement.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

import com.bootcamp.backend.common.policy.FeePolicy;
import com.bootcamp.backend.request.entity.PaymentMethod;
import com.bootcamp.backend.request.entity.PaymentStatus;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;

/**
 * 관리자 수금 목록 한 줄 (fee 브랜치). 누가(payerName) · 얼마(amount = 운임, 수수료 포함)를 내야 하는지.
 * 착불은 내는 곳이 화주가 아니라 하차지(받는 회사)
 */
public record AdminPaymentItem(Long shipmentId, UUID groupId, String title, String companyName,
		PaymentMethod method, String methodLabel, String payer, String payerName, BigDecimal amount,
		BigDecimal commission, BigDecimal driverPay, PaymentStatus status, String statusLabel, LocalDateTime paidAt,
		ShipmentStatus shipmentStatus, String shipmentStatusLabel, LocalDateTime pickupAt) {

	public static AdminPaymentItem from(Shipment s) {
		BigDecimal amount = s.chargeAmount();
		String company = s.getSenderCompany() != null ? s.getSenderCompany().getCompanyName()
				: s.getSenderUser() == null ? null : s.getSenderUser().getName();
		boolean cod = s.getPaymentMethod() == PaymentMethod.COD;
		String payerName = cod
				? "받는 곳 · " + s.getDeliverySido() + " " + s.getDeliverySigungu()
						+ (s.getDeliveryContactName() == null ? "" : " (" + s.getDeliveryContactName() + ")")
				: company;
		return new AdminPaymentItem(s.getShipmentId(), s.getGroupId(), titleOf(s), company, s.getPaymentMethod(),
				s.getPaymentMethod().getLabel(), cod ? "CONSIGNEE" : "SHIPPER", payerName, amount,
				FeePolicy.commission(amount), FeePolicy.driverPay(amount), s.getPaymentStatus(),
				s.getPaymentStatus() == null ? "청구 전" : s.getPaymentStatus().getLabel(), s.getPaidAt(), s.getStatus(),
				s.getStatus().getLabel(), s.getPickupAt());
	}

	static String titleOf(Shipment s) {
		return s.getTitle() != null && !s.getTitle().isBlank() ? s.getTitle()
				: s.getPickupSido() + " " + s.getPickupSigungu() + " → " + s.getDeliverySido() + " "
						+ s.getDeliverySigungu();
	}
}
