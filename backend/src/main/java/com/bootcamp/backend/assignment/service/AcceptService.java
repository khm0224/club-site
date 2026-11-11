package com.bootcamp.backend.assignment.service;

import com.bootcamp.backend.assignment.dto.OpenShipmentDetail;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.assignment.dto.OpenShipmentListItem;

/** 배차 · 기사 (C): 공개 요청 목록 · 상세 · 수락 */
public interface AcceptService {

	/** viewerUserId = 보는 기사의 회원 번호. 이 사람과 차단 관계인 화주의 요청은 빠짐 (P6-4) */
	PageResponse<OpenShipmentListItem> getOpenList(Long viewerUserId, String sort, int page, int size);

	/** 차단을 거르지 않는 목록 (기존 테스트용). 화면 API 는 위의 viewerUserId 판을 씀 */
	default PageResponse<OpenShipmentListItem> getOpenList(String sort, int page, int size) {
		return getOpenList(null, sort, page, size);
	}

	OpenShipmentDetail getOpenDetail(Long userId, Long shipmentId);

	Long accept(Long userId, Long shipmentId);
}
