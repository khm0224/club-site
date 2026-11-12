package com.bootcamp.backend.recurring.service;

import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.user.entity.UserStatus;

/**
 * 정기 배송 원본 요청의 요청자가 지금도 요청을 낼 수 있는 상태인지 (P5, 수정_단순 인증 잠금).
 * 운송 요청 등록(ShipmentServiceImpl.create)과 같은 조건: 회사 요청은 회사 사업자 인증 + 요청자 본인인증이 유지돼야 하고,
 * 개인 요청은 본인인증이 유지돼야 함 (이름 · 연락처를 바꾸면 풀림, P1-7). 계정은 이용 중(ACTIVE)이어야 함.
 * 자동 생성은 이 조건이 안 맞는 동안 요청을 만들지 않고 건너뛰며(규칙은 그대로), 다시 인증하면 이어서 만들어짐
 */
final class RecurringEligibility {

	private RecurringEligibility() {
	}

	/** 계정이 이용 중이고 인증이 유지되는지 */
	static boolean canRequest(Shipment template) {
		if (template.getSenderUser().getStatus() != UserStatus.ACTIVE) {
			return false;
		}
		return isVerified(template);
	}

	/** 회사 요청 = 회사 인증 완료 + 요청자 본인인증 유지, 개인 요청 = 본인인증 완료 (등록과 같은 조건) */
	static boolean isVerified(Shipment template) {
		boolean phoneVerified = template.getSenderUser().isPhoneVerified();
		return template.getSenderCompany() != null ? template.getSenderCompany().isApproved() && phoneVerified
				: phoneVerified;
	}
}
