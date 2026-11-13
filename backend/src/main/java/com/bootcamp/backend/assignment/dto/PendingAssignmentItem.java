package com.bootcamp.backend.assignment.dto;

import java.time.LocalDateTime;

import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.fasterxml.jackson.annotation.JsonUnwrapped;

/**
 * P3-5 기사의 수락 대기(PENDING) 배차 한 줄: 배차 칸(AssignmentResponse 그대로, 평평하게) + 어디서 온 배차인지.
 * source: APPLICATION = 내 지원서를 화주가 선정 (10번 #1), DIRECT = 회사가 지원서 없이 직접 배정 (P3-5b)
 * acceptDeadline: 응답 기한 (10번 #16, 계산 값)
 */
public record PendingAssignmentItem(
		@JsonUnwrapped AssignmentResponse assignment,
		Source source,
		LocalDateTime acceptDeadline) {

	public static PendingAssignmentItem from(ShipmentAssignment a) {
		return new PendingAssignmentItem(AssignmentResponse.from(a),
				a.getShipmentApplication() == null ? Source.DIRECT : Source.APPLICATION, a.acceptDeadline());
	}

	public enum Source {
		APPLICATION, DIRECT
	}
}
