package com.bootcamp.backend.settlement.dto;

import java.math.BigDecimal;
import java.util.List;

import com.bootcamp.backend.settlement.repository.SettlementRepository.StatusTotal;

/**
 * 기사 내 정산 전체 합계 (D-30). 목록 쪽(page)과 상관없이 내 정산 전부를 더한 값.
 * - 받을 돈(waiting) = 정산 대기 + 금액 확정 + 보류 의 지급액 합 (아직 안 받은 돈)
 * - 받은 돈(paid) = 지급 완료 의 지급액 합
 * - 취소는 어느 쪽에도 넣지 않음 (건수만 cancelledCount)
 */
public record SettlementSummaryResponse(
		BigDecimal waitingAmount,
		long waitingCount,
		long pendingCount,
		long confirmedCount,
		long onHoldCount,
		BigDecimal paidAmount,
		long paidCount,
		long cancelledCount,
		long totalCount) {

	public static SettlementSummaryResponse of(List<StatusTotal> totals) {
		BigDecimal waitingAmount = BigDecimal.ZERO;
		BigDecimal paidAmount = BigDecimal.ZERO;
		long pending = 0, confirmed = 0, onHold = 0, paid = 0, cancelled = 0;
		for (StatusTotal t : totals) {
			long count = t.getSettlementCount();
			BigDecimal amount = t.getPayoutSum() == null ? BigDecimal.ZERO : t.getPayoutSum();
			switch (t.getStatus()) {
				case PENDING -> { pending = count; waitingAmount = waitingAmount.add(amount); }
				case CONFIRMED -> { confirmed = count; waitingAmount = waitingAmount.add(amount); }
				case ON_HOLD -> { onHold = count; waitingAmount = waitingAmount.add(amount); }
				case PAID -> { paid = count; paidAmount = amount; }
				case CANCELLED -> cancelled = count;
			}
		}
		long waiting = pending + confirmed + onHold;
		return new SettlementSummaryResponse(waitingAmount, waiting, pending, confirmed, onHold, paidAmount, paid,
				cancelled, waiting + paid + cancelled);
	}
}
