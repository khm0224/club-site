package com.bootcamp.backend.assignment.service;

import java.util.List;

import com.bootcamp.backend.assignment.dto.AssignmentResponse;
import com.bootcamp.backend.assignment.dto.VisitCompleteRequest;
import com.bootcamp.backend.assignment.dto.VisitItem;

/**
 * P4-4 운행 단계 (배차 ACCEPTED 이후).
 * 출발 → 최초 상차지 → 경유지 1 → 경유지 2 → 최종 하차지 순서로만 진행 (건너뛰기 불가) → 화주 완료 확인.
 */
public interface TripService {

	/** 기사: 출발 (ACCEPTED → DEPARTED). 이때 지점 진행 행을 만듦 */
	AssignmentResponse depart(Long userId, Long assignmentId);

	/** 기사: 내 배차의 지점 목록 */
	List<VisitItem> getVisits(Long userId, Long assignmentId);

	/** 기사: 지금 지점 도착 */
	List<VisitItem> arrive(Long userId, Long assignmentId, Long executionId);

	/** 기사: 지금 지점 완료. 최초 상차 완료 → PICKED_UP, 최종 하차 완료 → DELIVERED */
	AssignmentResponse completeVisit(Long userId, Long assignmentId, Long executionId, VisitCompleteRequest request);

	/** 1차 "상차 완료" 버튼 (= 최초 상차지 도착 + 완료, 계획 수량 그대로) */
	AssignmentResponse pickUp(Long userId, Long assignmentId);

	/** 1차 "하차 완료" 버튼 (= 최종 하차지 도착 + 완료). 경유지가 남아 있으면 거절 */
	AssignmentResponse deliver(Long userId, Long assignmentId, VisitCompleteRequest request);

	/** 화주: 내 요청의 지금 배차 지점 진행 (배차가 없거나 출발 전이면 빈 목록) */
	List<VisitItem> getVisitsForShipper(Long userId, Long shipmentId);

	/** 화주: 완료 확인 (DELIVERED → COMPLETED, 배차 · 요청 둘 다) */
	AssignmentResponse confirm(Long userId, Long shipmentId);
}
