package com.bootcamp.backend.verification.verifier;

import com.bootcamp.backend.user.entity.AffiliationType;

/** 소속 운송사 (실제: 운송사 승인 · 위수탁 계약서 - 공개 API 없음) */
public interface CarrierVerifier {

	/** 운송사 정상 영업 + 소속 관계에 맞는 명단(직영 = directDrivers, 지입 = consignees)에 본인 이름 */
	CheckResult verify(String carrierBusinessNumber, AffiliationType affiliationType, String realName);
}
