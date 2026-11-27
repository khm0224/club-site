package com.bootcamp.backend.request.entity;

/**
 * 수금 상태 (fee 브랜치, shipments.payment_status). NULL = 아직 청구 전.
 * 선불(PREPAID): 등록하자마자 WAITING → 관리자 입금 확인(PAID) 뒤에야 기사 모집 (Shipment.isOpenAt)
 * 착불(COD): 하차 완료 때 WAITING (받는 회사가 청구 링크 보고 플랫폼에 입금)
 * 인수증 후불(RECEIPT): 화주 완료 확인 때 WAITING
 * 기사 정산 지급은 PAID 뒤에만 (SettlementServiceImpl.pay)
 */
public enum PaymentStatus {
	WAITING("입금 대기"),
	PAID("입금 완료");

	private final String label;

	PaymentStatus(String label) {
		this.label = label;
	}

	public String getLabel() {
		return label;
	}
}
