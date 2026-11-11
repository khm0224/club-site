package com.bootcamp.backend.assignment.dto;

/** P3-5b 회사 직접 배차 본문. driverId 필수 (우리 회사 ACTIVE 소속 기사), vehicleId 없으면 조건에 맞는 차를 자동으로 */
public record DirectAssignRequest(Long driverId, Long vehicleId) {
}
