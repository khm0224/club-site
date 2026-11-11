package com.bootcamp.backend.assignment.service;

import com.bootcamp.backend.assignment.dto.ApplicationResponse;
import com.bootcamp.backend.assignment.dto.ApplyRequest;
import com.bootcamp.backend.assignment.dto.MyApplicationItem;
import com.bootcamp.backend.assignment.entity.ShipmentApplicationStatus;
import com.bootcamp.backend.common.response.PageResponse;

/** 배차 · 기사 (C) P3-3: 기사 지원 · 철회 · 내 지원 목록 */
public interface ApplicationService {

	ApplicationResponse apply(Long userId, Long shipmentId, ApplyRequest request);

	ApplicationResponse withdraw(Long userId, Long shipmentApplicationId);

	/** status = null 이면 전체. 최신 지원 순 */
	PageResponse<MyApplicationItem> getMine(Long userId, ShipmentApplicationStatus status, int page, int size);
}
