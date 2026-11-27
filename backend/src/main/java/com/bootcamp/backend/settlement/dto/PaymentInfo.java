package com.bootcamp.backend.settlement.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.bootcamp.backend.common.policy.FeePolicy;
import com.bootcamp.backend.request.entity.PaymentMethod;
import com.bootcamp.backend.request.entity.PaymentStatus;
import com.bootcamp.backend.request.entity.Shipment;

/**
 * 화주 요청 상세의 결제 칸 (fee 브랜치). 화주만 보는 응답(ShipmentDetailResponse)에 붙음.
 * amount = 화주(착불이면 받는 회사)가 내는 돈 = 기사 운임 driverPay + 플랫폼 수수료 commission
 * payer: SHIPPER(화주) · CONSIGNEE(착불, 물건 받는 곳). token: 착불 청구 링크(/pay/{token})
 */
public record PaymentInfo(PaymentMethod method, String methodLabel, String payer, BigDecimal amount,
		BigDecimal driverPay, BigDecimal commission, BigDecimal commissionRate, PaymentStatus status,
		String statusLabel, LocalDateTime paidAt, String token, String bank, String account, String holder,
		String depositorHint) {

	public static PaymentInfo of(Shipment s) {
		BigDecimal amount = s.chargeAmount();
		PaymentStatus st = s.getPaymentStatus();
		return new PaymentInfo(s.getPaymentMethod(), s.getPaymentMethod().getLabel(),
				s.getPaymentMethod() == PaymentMethod.COD ? "CONSIGNEE" : "SHIPPER", amount, FeePolicy.driverPay(amount),
				FeePolicy.commission(amount), FeePolicy.rate(), st, st == null ? "청구 전" : st.getLabel(), s.getPaidAt(),
				s.getPaymentToken(), com.bootcamp.backend.common.policy.PaymentAccount.bank(),
				com.bootcamp.backend.common.policy.PaymentAccount.account(),
				com.bootcamp.backend.common.policy.PaymentAccount.holder(), "요청" + s.getShipmentId());
	}
}
