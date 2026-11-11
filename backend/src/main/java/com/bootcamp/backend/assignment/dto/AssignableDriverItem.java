package com.bootcamp.backend.assignment.dto;

import com.bootcamp.backend.user.entity.AffiliationType;

/**
 * P3-5b 직접 배차 후보: 우리 회사 ACTIVE 소속 기사 한 명 + 지금 직접 배차하면 통과하는지.
 * check.canAssign = 읽기 전용 EligibilityService.evaluate 통과 (지원 중인 기사 · 배차할 행이 없으면 false),
 * blockedReason = 첫 실패 사유, suitablePlateNumber = 조건에 맞는 첫 차 번호 (없으면 null)
 */
public record AssignableDriverItem(
		Long driverId,
		String name,
		AffiliationType affiliationType,
		Check check) {

	public record Check(boolean canAssign, String blockedReason, String suitablePlateNumber) {
	}
}
