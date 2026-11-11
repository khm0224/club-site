package com.bootcamp.backend.request.dto;

import java.util.List;
import java.util.UUID;

/**
 * 등록 완료 결과. shipmentId는 기존 화면이 이동할 첫 요청 ID입니다.
 * groupId는 복수 차량 묶음 번호(단독은 null), vehicleCount는 실제 생성된 모집 수,
 * shipmentIds는 DB에서 저장 결과를 확인할 차량별 요청 ID 목록입니다.
 */
public record ShipmentCreateResponse(Long shipmentId, UUID groupId, int vehicleCount, List<Long> shipmentIds) {
}
