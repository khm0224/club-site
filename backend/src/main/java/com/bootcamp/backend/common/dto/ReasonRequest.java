package com.bootcamp.backend.common.dto;

import jakarta.validation.constraints.Size;

/**
 * 사유 입력 (취소 · 거절 · 보류). 공통 화면 부품 ReasonModal(P3) 이 보내는 모양.
 * 사유 필수 여부는 각 서비스가 확인 (CANCELLED · REJECTED 는 DB CHECK 로도 필수).
 */
public record ReasonRequest(@Size(max = 1000, message = "사유는 1000자 이하로 입력해 주세요.") String reason) {

	/** 본문 없이 호출한 1차 화면 호환용: 사유가 비었으면 기본 문구 */
	public static String orDefault(ReasonRequest req, String defaultReason) {
		return req == null || req.reason() == null || req.reason().isBlank() ? defaultReason : req.reason().trim();
	}
}
