package com.bootcamp.backend.request.dto;

import java.math.BigDecimal;

/**
 * 화주 대시보드 현황 카드 (ver18 상태 기준).
 * pickedUp = 운송 중, delivered = 하차 완료(화주 완료 확인 대기), completedThisMonth · fareThisMonth = 이번 달 완료 확인 기준
 */
public record DashboardSummary(long requested, long assigned, long pickedUp, long delivered,
		long completedThisMonth, BigDecimal fareThisMonth) {
}
