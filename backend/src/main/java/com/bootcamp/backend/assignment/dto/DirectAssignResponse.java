package com.bootcamp.backend.assignment.dto;

import com.bootcamp.backend.assignment.entity.AssignmentStatus;

/** P3-5b 직접 배차 결과: 새 배차 (PENDING → 기사가 수락 · 거절) + 배차된 요청 행 + 기사 · 차량 요약 */
public record DirectAssignResponse(
		Long shipmentAssignmentId,
		AssignmentStatus assignmentStatus,
		Long shipmentId,
		DriverBrief driver,
		VehicleBrief vehicle) {

	public record DriverBrief(Long driverId, String name) {
	}

	public record VehicleBrief(Long vehicleId, String plateNumber) {
	}
}
