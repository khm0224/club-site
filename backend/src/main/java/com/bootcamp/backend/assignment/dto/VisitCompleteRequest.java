package com.bootcamp.backend.assignment.dto;

import java.math.BigDecimal;
import java.util.List;

import com.bootcamp.backend.assignment.entity.CargoOperationType;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

/**
 * 지점 완료 (P4-4). 본문 없이 보내도 됨 (계획 수량 그대로).
 * receiverName: 최종 하차 · 경유지 하차(DROPOFF · BOTH) 완료 때 필수.
 * operations: 실제 싣고 내린 양. 비우면 계획 그대로. 계획과 다르면 memo 필수.
 */
public record VisitCompleteRequest(
		@Size(max = 100, message = "인수자 이름은 100자까지 쓸 수 있습니다.") String receiverName,
		@Size(max = 1000, message = "메모는 1000자까지 쓸 수 있습니다.") String memo,
		List<@Valid OperationInput> operations) {

	public record OperationInput(
			@NotNull(message = "화물 항목을 골라 주세요.") Long cargoItemId,
			@NotNull(message = "상차 · 하차를 골라 주세요.") CargoOperationType operationType,
			@NotNull(message = "무게를 입력해 주세요.") @Positive(message = "무게는 0보다 커야 합니다.") BigDecimal weightKg,
			@NotNull(message = "수량을 입력해 주세요.") @Positive(message = "수량은 0보다 커야 합니다.") Integer quantity) {
	}

	public static VisitCompleteRequest empty() {
		return new VisitCompleteRequest(null, null, null);
	}
}
