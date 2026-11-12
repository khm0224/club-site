package com.bootcamp.backend.assignment.service;

import java.util.List;

import com.bootcamp.backend.assignment.dto.ApplicantItem;
import com.bootcamp.backend.assignment.dto.ApplicationResponse;
import com.bootcamp.backend.assignment.dto.SelectResponse;
import com.bootcamp.backend.assignment.entity.ShipmentApplicationStatus;

/** 배차 · 기사 (C) P3-4: 화주 · 회사 담당자의 지원자 목록 · 선정 · 거절 */
public interface ApplicationReviewService {

	/** status = null 이면 전체. PENDING 먼저, 그 안에서 지원 시각 오래된 순. 묶음이면 묶음 전체 행의 지원서 */
	List<ApplicantItem> getApplicants(Long userId, Long shipmentId, ShipmentApplicationStatus status);

	SelectResponse select(Long userId, Long shipmentApplicationId, Long vehicleIdOrNull);

	ApplicationResponse reject(Long userId, Long shipmentApplicationId, String reason);
}
