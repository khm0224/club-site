package com.bootcamp.backend.assignment.service;

import java.util.List;

import com.bootcamp.backend.assignment.dto.AssignableDriverItem;
import com.bootcamp.backend.assignment.dto.DirectAssignResponse;

/** 배차 · 기사 (C) P3-5b: 회사 요청을 지원서 없이 우리 회사 소속 기사에게 직접 배차 (ADMIN · DISPATCHER) */
public interface DirectAssignmentService {

	/** 배차 PENDING (shipment_application_id NULL). 기사는 P3-5 수락 · 거절로 처리 */
	DirectAssignResponse assign(Long userId, Long shipmentId, Long driverId, Long vehicleIdOrNull);

	/** 우리 회사 ACTIVE 소속 기사 목록 + 지금 직접 배차하면 통과하는지 */
	List<AssignableDriverItem> getAssignableDrivers(Long userId, Long shipmentId);
}
