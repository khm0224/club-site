package com.bootcamp.backend.request.dto;

import java.math.BigDecimal;
import java.util.List;

import com.bootcamp.backend.request.entity.PackagingType;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

/** 등록 화면에서 입력한 화물 한 건과 경유지별 하차 계획. */
public record ShipmentCargoItemRequest(
        @NotBlank @Size(max = 150) String name,
        @NotNull PackagingType quantityUnit,
        @NotNull @Positive Integer quantity,
        @NotNull @DecimalMin("0.01") @Digits(integer = 8, fraction = 2) BigDecimal weightKg,

        // 0은 최초 상차지, 1과 2는 요청의 stops 배열 순서입니다.
        @NotNull @Min(0) @Max(2) Integer pickupSeq,

        // 경유지에서 내릴 수량입니다. 남은 수량은 서버가 최종 하차지에 배정합니다.
        @NotNull @Size(max = 2) List<@NotNull @Valid UnloadRequest> unloads
) {
    public record UnloadRequest(
            @NotNull @Min(1) @Max(2) Integer stopSeq,
            @NotNull @Positive Integer quantity
    ) {
    	
    }
}