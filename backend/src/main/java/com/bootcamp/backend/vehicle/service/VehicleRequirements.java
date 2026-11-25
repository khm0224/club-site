package com.bootcamp.backend.vehicle.service;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.request.entity.CargoTemperature;
import com.bootcamp.backend.vehicle.entity.VehicleType;

/** 요청·견적·회사 차량 조회에서 같은 온도/차종 조합을 검증한다. */
public final class VehicleRequirements {
    private VehicleRequirements() {}

    public static void validate(CargoTemperature temperature, VehicleType type) {
        if (type != null && type.isDualTemperature()) {
            throw BusinessException.badRequest("운송 요청은 운송 온도에 맞는 차종을 선택해 주세요. 겸용은 실제 차량 등록에만 사용합니다.");
        }
        // 무관은 온도 조건 안에서 차량을 고르므로 허용한다.
        if (type != null && !type.supportsTemperature(temperature)) {
            throw BusinessException.badRequest("운송 온도에 맞는 차종을 선택해 주세요. 냉장·냉동 전용 차량은 서로 대체할 수 없습니다.");
        }
    }
}
