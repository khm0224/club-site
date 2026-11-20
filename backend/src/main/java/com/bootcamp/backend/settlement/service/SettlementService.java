package com.bootcamp.backend.settlement.service;

import java.math.BigDecimal;

import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.settlement.dto.SettlementResponse;
import com.bootcamp.backend.settlement.dto.SettlementSummaryResponse;

/** P6-1 정산 */
public interface SettlementService {

	/** 화주 완료 확인(배차 COMPLETED)과 같은 트랜잭션에서 1건 생성. 이미 있으면 그대로 */
	void createFor(ShipmentAssignment assignment);

	/** 기사: 내 정산 내역 */
	PageResponse<SettlementResponse> getMine(Long userId, int page, int size);

	/** 기사: 내 정산 전체 합계 (받을 돈 · 받은 돈 · 상태별 건수, D-30) */
	SettlementSummaryResponse getMySummary(Long userId);

	/** 관리자: 목록 ?status=PENDING,CONFIRMED... (비우면 전체) */
	PageResponse<SettlementResponse> getAll(String status, int page, int size);

	SettlementResponse changeFare(Long settlementId, BigDecimal fareAmount);

	SettlementResponse confirm(Long settlementId);

	/** 지급 → 기사에게 SETTLEMENT_PAID 알림 */
	SettlementResponse pay(Long settlementId);

	SettlementResponse hold(Long settlementId, String reason);

	SettlementResponse cancel(Long settlementId, String reason);
}
