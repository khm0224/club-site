package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.request.entity.PackagingType;
import com.bootcamp.backend.request.entity.ShipmentCargoItem;

class ShipmentCargoItemCopyTest {

    @Test
    void 복사할_때_납품과_회수_구분을_유지한다() {
        for (boolean returnsToOrigin : new boolean[] { false, true }) {
            ShipmentCargoItem source = ShipmentCargoItem.builder()
                    .name("빈 팔레트")
                    .quantityUnit(PackagingType.PALLET)
                    .quantity(10)
                    .weightKg(new BigDecimal("100.00"))
                    .returnsToOrigin(returnsToOrigin)
                    .createdAt(LocalDateTime.now())
                    .build();

            ShipmentCargoItem copied =
                    ShipmentCargoItem.copyOf(null, source, null, null);

            assertEquals(returnsToOrigin, copied.isReturnsToOrigin(),
                    "복사 후에도 회수 여부가 유지되어야 합니다.");
            assertEquals(source.getQuantity(), copied.getQuantity());
            assertEquals(source.getWeightKg(), copied.getWeightKg());
        }
    }

    @Test
    void 기존_빌더_호출은_일반_납품_화물로_생성한다() {
        ShipmentCargoItem item = ShipmentCargoItem.builder()
                .name("납품품")
                .build();

        assertFalse(item.isReturnsToOrigin());
    }
}
