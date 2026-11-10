package com.bootcamp.backend.assignment.dto;

import com.bootcamp.backend.request.dto.ShipmentListItem;
import com.fasterxml.jackson.annotation.JsonUnwrapped;

/**
 * 기사 공개 목록 한 줄 (P3-1). 기존 목록 칸(ShipmentListItem)은 그대로 펼쳐서 내보내고 묶음 대수만 더함.
 * groupTotal = 같은 group_id 의 취소 아닌 행 수, groupRemaining = 그중 아직 공개(REQUESTED + 상차 전)인 행 수.
 * 단독 요청(group_id 없음)은 둘 다 null. 이 줄의 shipmentId = 묶음에서 남은 행 하나 (번호가 가장 작은 것)
 */
public record OpenShipmentListItem(
		@JsonUnwrapped ShipmentListItem item,
		Integer groupTotal,
		Integer groupRemaining) {
}
