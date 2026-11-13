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

        // 출발=0, 경유=1..N, 납품=N+1. 납품지 상차는 왕복에서만 허용합니다.
        @NotNull @Min(0) @Max(2) Integer pickupSeq,

        // 왕복은 납품=N+1, 복귀=N+2도 지정 가능. 경로 유효성은 서버에서 검사합니다.
        // 나머지는 납품지에 배정하며, 납품지에서 실은 회수품의 나머지는 복귀지에 배정합니다.
        @NotNull @Size(max = 3) List<@NotNull @Valid UnloadRequest> unloads
) {
    public record UnloadRequest(
            @NotNull @Min(1) @Max(3) Integer stopSeq,
            @NotNull @Positive Integer quantity
    ) {
    	
    }
}
