package com.bootcamp.backend.assignment.service;

import java.time.LocalDateTime;
import java.util.List;

import com.bootcamp.backend.assignment.dto.AssignmentResponse;
import com.bootcamp.backend.assignment.dto.PendingAssignmentItem;

/**
 * 배차 · 기사 (C) P3-5: 기사가 수락 대기(PENDING) 배차를 수락 · 거절, 수락 대기 목록.
 * P3-6a: 출발 전 취소 — 기사(ACCEPTED 만) · 회사(PENDING · ACCEPTED, 10번 #12 권한). 거절과 같은 트랜잭션 함수로 요청을 다시 엶
 * 10번 #16: 수락 대기 응답 기한 — 지나면 수락 · 거절 409, 스케줄러가 expire 로 취소 (같은 endAndReopen)
 */
public interface AssignmentDecisionService {

	AssignmentResponse accept(Long userId, Long assignmentId);

	AssignmentResponse reject(Long userId, Long assignmentId, String reason);

	List<PendingAssignmentItem> getPending(Long userId);

	AssignmentResponse cancelByDriver(Long userId, Long assignmentId, String reason);

	AssignmentResponse cancelByCompany(Long userId, Long shipmentId, Long assignmentId, String reason);

	/**
	 * 10번 #16 응답 기한이 지난 수락 대기 배차 하나를 시스템이 취소 (자기 트랜잭션, AssignmentExpiryService 가 한 건씩 부름).
	 * true = 만료함, false = 잠근 뒤 보니 이미 처리됐거나 기한 전이라 건너뜀
	 */
	boolean expire(Long assignmentId, LocalDateTime now);
}
