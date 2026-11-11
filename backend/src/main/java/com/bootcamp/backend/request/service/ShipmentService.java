package com.bootcamp.backend.request.service;

import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.request.dto.DashboardSummary;
import com.bootcamp.backend.request.dto.EstimateRequest;
import com.bootcamp.backend.request.dto.ShipmentCreateRequest;
import com.bootcamp.backend.request.dto.ShipmentCreateResponse;
import com.bootcamp.backend.request.dto.ShipmentDetailResponse;
import com.bootcamp.backend.request.dto.ShipmentListItem;
import com.bootcamp.backend.request.entity.ShipmentStatus;

public interface ShipmentService {

	FeeCalculator.Breakdown estimate(EstimateRequest request);

	Long create(Long userId, ShipmentCreateRequest request);

	/** 모집 인원을 반영한 등록 결과(묶음 번호·차량별 요청 번호 포함). */
	ShipmentCreateResponse createWithResult(Long userId, ShipmentCreateRequest request);

	PageResponse<ShipmentListItem> getMyList(Long userId, ShipmentStatus status, int page, int size);

	ShipmentDetailResponse getDetail(Long userId, Long shipmentId);

	void cancel(Long userId, Long shipmentId, String reason);

	DashboardSummary getSummary(Long userId);
}
