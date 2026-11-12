package com.bootcamp.backend.assignment.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import com.bootcamp.backend.assignment.entity.CargoOperationType;
import com.bootcamp.backend.assignment.entity.VisitRole;
import com.bootcamp.backend.request.entity.PackagingType;
import com.bootcamp.backend.request.entity.StopType;

/**
 * 운행 지점 하나 (P4-4 · P4-5). 기사 운행 화면과 화주 상세가 같이 씀.
 * order: 0 = 최초 상차지, 1~2 = 경유지, 마지막 = 최종 하차지.
 * current: 지금 처리할 지점 (앞 지점이 모두 완료된 첫 지점). 운행 중이 아니면 모두 false.
 * stopType: 경유지만 (PICKUP · DROPOFF · BOTH). 최초 상차지 · 최종 하차지는 NULL.
 */
public record VisitItem(
		Long executionId,
		int order,
		VisitRole visitRole,
		String visitRoleLabel,
		StopType stopType,
		String stopTypeLabel,
		String address,
		String detailAddress,
		BigDecimal lat,
		BigDecimal lng,
		String contactName,
		String contactPhone,
		String planMemo,
		LocalDateTime scheduledAt,
		LocalDateTime arrivedAt,
		LocalDateTime completedAt,
		String receiverName,
		String memo,
		boolean receiverRequired,
		boolean current,
		List<CargoLine> cargo) {

	/** 이 지점에서 할 화물 작업 1줄. done* 는 완료 전이면 NULL */
	public record CargoLine(
			Long cargoItemId,
			String name,
			PackagingType quantityUnit,
			CargoOperationType operationType,
			String operationLabel,
			BigDecimal plannedWeightKg,
			int plannedQuantity,
			BigDecimal doneWeightKg,
			Integer doneQuantity) {
	}
}
