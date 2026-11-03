package com.bootcamp.backend.assignment.service;

import java.util.List;

import com.bootcamp.backend.assignment.dto.DispatchResponse;
import com.bootcamp.backend.common.response.PageResponse;

/** 운송 진행 · 내역 (D) */
public interface AssignmentService {

	/** filter: ACTIVE(진행 중) / COMPLETED / CANCELED / 그 외 전체 */
	PageResponse<DispatchResponse> getMyDispatches(Long userId, String filter, int page, int size);

	List<DispatchResponse> getCurrent(Long userId);

	DispatchResponse getDetail(Long userId, Long dispatchId);

	DispatchResponse depart(Long userId, Long dispatchId);

	DispatchResponse pickUp(Long userId, Long dispatchId);

	DispatchResponse complete(Long userId, Long dispatchId);

	DispatchResponse cancel(Long userId, Long dispatchId);
}
