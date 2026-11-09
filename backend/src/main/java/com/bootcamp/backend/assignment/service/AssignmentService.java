package com.bootcamp.backend.assignment.service;

import java.util.List;

import com.bootcamp.backend.assignment.dto.AssignmentResponse;
import com.bootcamp.backend.common.response.PageResponse;

/** 기사 운행 진행 · 내역 */
public interface AssignmentService {

	/** filter: ACTIVE(진행 중) / DELIVERED / COMPLETED / CANCELLED / 그 외 전체 */
	PageResponse<AssignmentResponse> getMyAssignments(Long userId, String filter, int page, int size);

	List<AssignmentResponse> getCurrent(Long userId);

	AssignmentResponse getDetail(Long userId, Long assignmentId);

	AssignmentResponse depart(Long userId, Long assignmentId);

	AssignmentResponse pickUp(Long userId, Long assignmentId);

	/** 최종 하차 완료 → DELIVERED (1차 complete) */
	AssignmentResponse deliver(Long userId, Long assignmentId);

	AssignmentResponse cancel(Long userId, Long assignmentId, String reason);
}
