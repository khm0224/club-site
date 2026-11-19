package com.bootcamp.backend.assignment.dto;

import java.math.BigDecimal;

import com.bootcamp.backend.vehicle.entity.VehicleType;
import com.fasterxml.jackson.annotation.JsonUnwrapped;

/**
 * P3-4 화주용 지원자 목록 한 줄: 지원서 칸(평평하게) + 기사 · 차량 요약 + 선정 가능 여부.
 * 기사 연락처는 보내지 않음 (배차 뒤에도 화주 화면은 운송 상세에서만).
 * vehicle = 지원서에 지정된 차 (없으면 null = 선정 때 지정). check = PENDING 만, 그 밖은 null.
 */
public record ApplicantItem(
		@JsonUnwrapped ApplicationResponse application,
		DriverBrief driver,
		VehicleBrief vehicle,
		Check check) {

	/**
	 * ratingAverage: 받은 평가 평균 (소수 1자리, 평가 없으면 NULL), ratingCount: 받은 평가 수 (P6-3)
	 * profileImageUrl: 기사 프로필 사진 주소 /api/files/profile/... (3차 A1, 사진 없으면 null)
	 */
	public record DriverBrief(Long driverId, String name, Double ratingAverage, long ratingCount,
			String profileImageUrl) {
	}

	public record VehicleBrief(Long vehicleId, String plateNumber, VehicleType vehicleType, BigDecimal tonnage,
			boolean hasLift) {
	}

	/** canSelect = 지금 선정하면 통과하는지 (읽기 전용 EligibilityService.evaluate), blockedReason = 첫 실패 사유 */
	public record Check(boolean canSelect, String blockedReason) {
	}
}
