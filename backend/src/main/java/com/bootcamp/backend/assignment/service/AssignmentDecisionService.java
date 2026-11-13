package com.bootcamp.backend.assignment.service;

import java.util.List;

import com.bootcamp.backend.assignment.dto.AssignmentResponse;
import com.bootcamp.backend.assignment.dto.PendingAssignmentItem;

/**
 * 배차 · 기사 (C) P3-5: 기사가 수락 대기(PENDING) 배차를 수락 · 거절, 수락 대기 목록.
 * P3-6a: 출발 전 취소 — 기사(ACCEPTED 만) · 회사(PENDING · ACCEPTED, 10번 #12 권한). 거절과 같은 트랜잭션 함수로 요청을 다시 엶
 */
public interface AssignmentDecisionService {

	AssignmentResponse accept(Long userId, Long assignmentId);

	AssignmentResponse reject(Long userId, Long assignmentId, String reason);

	List<PendingAssignmentItem> getPending(Long userId);

	AssignmentResponse cancelByDriver(Long userId, Long assignmentId, String reason);

	AssignmentResponse cancelByCompany(Long userId, Long shipmentId, Long assignmentId, String reason);
}
