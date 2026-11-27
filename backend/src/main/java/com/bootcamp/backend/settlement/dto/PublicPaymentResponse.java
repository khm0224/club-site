package com.bootcamp.backend.settlement.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.bootcamp.backend.request.entity.PaymentStatus;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;

/**
 * 착불 청구 링크 (/pay/{token}, 로그인 없음). 물건을 받는 회사가 보는 화면.
 * 내는 돈(amount, 수수료 포함) · 입금 계좌 · 입금자명 안내(요청번호)만. 기사 · 화주 연락처 · 수수료 내역은 넣지 않음
 * stage: BEFORE_DELIVERY(아직 운송 전, 하차 뒤 입금) · WAITING(입금 대기) · PAID(입금 완료) · CANCELLED(요청 취소)
 */
public record PublicPaymentResponse(Long shipmentId, String title, String senderName, String pickupArea,
		String deliveryArea, String deliveryAddress, LocalDateTime pickupAt, String shipmentStatusLabel,
		BigDecimal amount, String stage, String stageLabel, LocalDateTime paidAt, String bank, String account,
		String holder, String depositorHint) {

	public static PublicPaymentResponse of(Shipment s, String bank, String account, String holder) {
		String stage = s.getStatus() == ShipmentStatus.CANCELLED ? "CANCELLED"
				: s.getPaymentStatus() == PaymentStatus.PAID ? "PAID"
				: s.getPaymentStatus() == PaymentStatus.WAITING ? "WAITING" : "BEFORE_DELIVERY";
		String label = switch (stage) {
		case "CANCELLED" -> "취소된 요청이에요";
		case "PAID" -> "입금 확인됐어요";
		case "WAITING" -> "입금해 주세요";
		default -> "물건을 받은 뒤 입금해 주세요";
		};
		return new PublicPaymentResponse(s.getShipmentId(), AdminPaymentItem.titleOf(s),
				s.getSenderCompany() != null ? s.getSenderCompany().getCompanyName() : null,
				s.getPickupSido() + " " + s.getPickupSigungu(), s.getDeliverySido() + " " + s.getDeliverySigungu(),
				s.getDeliveryAddress(), s.getPickupAt(), s.getStatus().getLabel(), s.chargeAmount(), stage, label,
				s.getPaidAt(), bank, account, holder, "요청" + s.getShipmentId());
	}
}
