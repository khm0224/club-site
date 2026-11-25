package com.bootcamp.backend.vehicle;

import static org.junit.jupiter.api.Assertions.*;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.request.entity.CargoTemperature;
import com.bootcamp.backend.request.service.RegistrationQuoteService;
import com.bootcamp.backend.vehicle.entity.VehicleType;
import com.bootcamp.backend.vehicle.service.VehicleRequirements;

class VehicleRequirementsTest {
    @Test void 겸용_코드는_실제차량에만_쓰고_운송요청에는_기존차종을_사용한다() {
        for (var temperature : CargoTemperature.values()) {
            assertThrows(BusinessException.class, () -> VehicleRequirements.validate(temperature, VehicleType.DUAL_TEMP_BOX));
            assertThrows(BusinessException.class, () -> VehicleRequirements.validate(temperature, VehicleType.DUAL_TEMP_WING_BODY));
        }
    }
    @Test void 저온_무관을_허용하고_반대_온도와_일반차종은_거절한다() {
        assertDoesNotThrow(() -> VehicleRequirements.validate(CargoTemperature.CHILLED, null));
        assertDoesNotThrow(() -> VehicleRequirements.validate(CargoTemperature.FROZEN, null));
        for (var type : new VehicleType[]{VehicleType.CARGO, VehicleType.BOX, VehicleType.WING_BODY,
                VehicleType.FREEZER, VehicleType.FREEZER_WING_BODY}) {
            assertThrows(BusinessException.class, () -> VehicleRequirements.validate(CargoTemperature.CHILLED, type));
        }
        assertThrows(BusinessException.class, () -> VehicleRequirements.validate(CargoTemperature.FROZEN, VehicleType.REFRIGERATED_WING_BODY));
    }

    @Test void 견적_조건도_같은_규칙으로_검사한다() {
        assertDoesNotThrow(() -> new RegistrationQuoteService.Pricing(BigDecimal.ONE, null, CargoTemperature.CHILLED, false, false, 1));
        assertThrows(BusinessException.class, () -> new RegistrationQuoteService.Pricing(BigDecimal.ONE,
            VehicleType.FREEZER, CargoTemperature.CHILLED, false, false, 1));
    }
}
