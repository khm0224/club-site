package com.bootcamp.backend.assignment.service;

import com.bootcamp.backend.assignment.dto.OpenShipmentDetail;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.assignment.dto.OpenShipmentListItem;

/** 배차 · 기사 (C): 공개 요청 목록 · 상세 (배차 수락 · 거절은 AssignmentDecisionService) */
public interface AcceptService {

	PageResponse<OpenShipmentListItem> getOpenList(String sort, int page, int size);

	OpenShipmentDetail getOpenDetail(Long userId, Long shipmentId);
}
