package com.bootcamp.backend.assignment.service;

import java.util.List;

import com.bootcamp.backend.assignment.dto.AssignmentResponse;
import com.bootcamp.backend.assignment.dto.PendingAssignmentItem;

/** 배차 · 기사 (C) P3-5: 기사가 수락 대기(PENDING) 배차를 수락 · 거절, 수락 대기 목록 */
public interface AssignmentDecisionService {

	AssignmentResponse accept(Long userId, Long assignmentId);

	AssignmentResponse reject(Long userId, Long assignmentId, String reason);

	List<PendingAssignmentItem> getPending(Long userId);
}
