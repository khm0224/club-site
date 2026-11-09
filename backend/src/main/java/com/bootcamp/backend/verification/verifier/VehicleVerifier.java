package com.bootcamp.backend.verification.verifier;

import java.math.BigDecimal;

import com.bootcamp.backend.vehicle.entity.VehicleType;
import com.bootcamp.backend.verification.registry.RegistryData.Vehicle;

/** 차량 등록원부 (실제: 국토부 - 조회 제한) */
public interface VehicleVerifier {

	/**
	 * 존재 · 영업용 · 차종/톤수 일치 (7단계 3번).
	 * 통과하면 등록 정보(명의 · 수탁 차주)를 같이 돌려줌 → 명의 판단은 VehicleOwnershipRule (7단계 4번)
	 */
	VehicleCheck verify(String plateNumber, VehicleType vehicleType, BigDecimal tonnage);

	/** registered 는 통과했을 때만 값이 있음 */
	record VehicleCheck(CheckResult result, Vehicle registered) {
	}
}
