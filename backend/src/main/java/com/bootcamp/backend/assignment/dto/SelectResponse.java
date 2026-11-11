package com.bootcamp.backend.assignment.dto;

import com.bootcamp.backend.assignment.entity.AssignmentStatus;

/** P3-4 선정 결과: 선정된 지원서 + 새 배차 번호 · 상태 (PENDING, 기사 수락은 P3-5) */
public record SelectResponse(
		ApplicationResponse application,
		Long shipmentAssignmentId,
		AssignmentStatus assignmentStatus) {
}
