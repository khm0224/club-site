package com.bootcamp.backend.assignment.service;

import java.util.Optional;

import org.springframework.http.HttpStatus;

import com.bootcamp.backend.vehicle.entity.Vehicle;

/**
 * P3-2 수락 조건 검사 결과 (EligibilityService.evaluate).
 * 항목별 값은 상세 화면용, block 은 검사 순서상 첫 번째 실패 (없으면 null = 통과).
 * vehicle = 차량 검사를 모두 통과한 첫 차 (없으면 비어 있음).
 */
public record EligibilityResult(boolean pickupPassed, boolean verified, boolean drivable, boolean licenseValid,
		boolean scheduleConflict, Optional<Vehicle> vehicle, Block block) {

	/** 실패 1건: 응답 코드 + 사용자에게 보여줄 메시지 */
	public record Block(HttpStatus status, String message) {
	}

	public boolean eligible() {
		return block == null;
	}

	public String blockedReason() {
		return block == null ? null : block.message();
	}
}
