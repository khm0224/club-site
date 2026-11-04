package com.bootcamp.backend.request.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.bootcamp.backend.vehicle.entity.VehicleType;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** 운송 요청 등록. 요금은 받지 않고 서버에서 계산합니다. */
@Getter
@NoArgsConstructor
public class ShipmentCreateRequest {

	@NotBlank(message = "상차지 주소를 입력해 주세요.")
	private String pickupAddress;

	@NotBlank(message = "하차지 주소를 입력해 주세요.")
	private String deliveryAddress;

	private String receiverName;

	@Pattern(regexp = "^$|^01\\d-\\d{4}-\\d{4}$", message = "받는 분 연락처는 010-1234-5678 형식(11자리)으로 입력해 주세요.")
	private String receiverPhone;

	@NotBlank(message = "화물 종류를 선택해 주세요.")
	private String cargoType;

	@DecimalMin(value = "0.1", message = "화물 무게를 확인해 주세요.")
	@DecimalMax(value = "25000", message = "화물 무게는 25,000kg 이하만 가능합니다.")
	private BigDecimal cargoWeight;

	private VehicleType requiredVehicleType;

	@DecimalMin(value = "0.5", message = "필요 톤수를 확인해 주세요.")
	@DecimalMax(value = "25", message = "필요 톤수는 25톤 이하만 가능합니다.")
	private BigDecimal requiredTonnage;

	/** 1차는 직접 입력 (2차에 지도 API로 자동 계산) */
	@DecimalMin(value = "0", message = "거리를 확인해 주세요.")
	private BigDecimal distanceKm;

	@NotNull(message = "상차 희망 시각을 입력해 주세요.")
	private LocalDateTime pickupAt;

	private LocalDateTime deliveryDueAt;

	@Size(max = 500, message = "요청 사항은 500자 이하로 입력해 주세요.")
	private String memo;
}
