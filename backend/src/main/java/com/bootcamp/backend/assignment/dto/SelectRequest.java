package com.bootcamp.backend.assignment.dto;

/** P3-4 선정 본문. vehicleId = 확정할 기사 차 (없으면 지원서의 차, 그것도 없으면 조건에 맞는 차를 자동으로) */
public record SelectRequest(Long vehicleId) {
}
