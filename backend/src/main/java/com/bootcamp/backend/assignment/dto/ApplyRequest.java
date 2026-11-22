package com.bootcamp.backend.assignment.dto;

/** P3-3 지원 본문. vehicleId = 지원할 내 차 (없으면 선정 때 지정), message = 화주에게 전달할 말 (500자까지) */
public record ApplyRequest(Long vehicleId, String message,
        com.bootcamp.backend.assignment.entity.VehicleUsageType vehicleUsageType) {
    public ApplyRequest(Long vehicleId, String message) { this(vehicleId,message,null); }
}
