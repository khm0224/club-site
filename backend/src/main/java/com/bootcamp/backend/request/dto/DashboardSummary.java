package com.bootcamp.backend.request.dto;

/** 회사 대시보드 현황 카드 */
public record DashboardSummary(long requested, long assigned, long inTransit, long completedThisMonth, long feeThisMonth) {
}
