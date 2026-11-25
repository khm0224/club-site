package com.bootcamp.backend.request.dto;

import java.util.List;
import jakarta.validation.Valid;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.bootcamp.backend.request.entity.CargoTemperature;
import com.bootcamp.backend.request.entity.CargoType;
import com.bootcamp.backend.request.entity.LoadType;
import com.bootcamp.backend.request.entity.PackagingType;
import com.bootcamp.backend.request.entity.PaymentMethod;
import com.bootcamp.backend.request.entity.TripType;
import com.bootcamp.backend.request.entity.VehicleProvisionType;
import com.bootcamp.backend.vehicle.entity.VehicleType;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * 운송 요청 등록 (ver18 직행 요청 칸). 운임은 받지 않고 서버에서 계산합니다.
 *
 * P0: 칸 모양 + 필수 여부만. 규칙 검사(2차_내용 P2-2 표: 톤수 10개 · 무게 ≤ 톤수 · 온도 ↔ 차종 ·
 * 상차 ≥ 지금 + 1시간 · 기타 품명 등)와 등록 화면은 P2, 경유지 · 왕복 · 화물 항목은 P4 가 붙입니다.
 */
@Getter
@NoArgsConstructor
public class ShipmentCreateRequest {
	/** 화면(RequestCreatePage PHONE_RE)과 같은 모양 */
	private static final String PHONE_REGEX = "^01[0-9]-[0-9]{4}-[0-9]{4}$";

    private Long sourceShipmentId;
    private java.util.UUID quoteId;
    public void resolveStopTimes(List<LocalDateTime> values) {
        var resolved=new java.util.ArrayList<ShipmentStopRequest>();
        for(int i=0;i<stops.size();i++) resolved.add(stops.get(i).withScheduledAt(values.get(i)));
        stops=List.copyOf(resolved);
    }

	@Size(max = 255, message = "공고 제목은 255자 이하로 입력해 주세요.")
	private String title;

	/** 생략하면 기존 요청과 동일하게 편도 처리합니다. */
	@NotNull(message = "운송 구분을 선택해 주세요.")
	private TripType tripType = TripType.ONE_WAY;

	// ===== 상차지 (주소 검색 결과) =====
	private Long pickupLocationId;

	@NotBlank(message = "주소 검색으로 주소를 선택해 주세요.")
	private String pickupAddress;

	private String pickupDetailAddress;

	@NotBlank(message = "주소 검색으로 주소를 선택해 주세요.")
	private String pickupZonecode;

	@NotBlank(message = "주소 검색으로 주소를 선택해 주세요.")
	private String pickupSido;

	@NotBlank(message = "주소 검색으로 주소를 선택해 주세요.")
	private String pickupSigungu;

	@NotNull(message = "주소 검색으로 주소를 선택해 주세요.")
	private BigDecimal pickupLat;

	@NotNull(message = "주소 검색으로 주소를 선택해 주세요.")
	private BigDecimal pickupLng;

	@NotBlank(message = "상차지 담당자 이름을 입력해 주세요.")
	private String pickupContactName;

	@NotBlank(message = "상차지 담당자 연락처를 입력해 주세요.")
	@jakarta.validation.constraints.Pattern(regexp = PHONE_REGEX, message = "담당자 연락처는 010-0000-0000 형식으로 입력해 주세요.")
	private String pickupContactPhone;

	// 메모 · 화물 설명은 DB 가 text 라 길이가 없어 요청 사항(notes)과 같은 500자로 제한 (REPORT 25)
	@Size(max = 500, message = "상차지 메모는 500자 이하로 입력해 주세요.")
	private String pickupMemo;

	// ===== 하차지 =====
	private Long deliveryLocationId;

	@NotBlank(message = "주소 검색으로 주소를 선택해 주세요.")
	private String deliveryAddress;

	private String deliveryDetailAddress;

	@NotBlank(message = "주소 검색으로 주소를 선택해 주세요.")
	private String deliveryZonecode;

	@NotBlank(message = "주소 검색으로 주소를 선택해 주세요.")
	private String deliverySido;

	@NotBlank(message = "주소 검색으로 주소를 선택해 주세요.")
	private String deliverySigungu;

	@NotNull(message = "주소 검색으로 주소를 선택해 주세요.")
	private BigDecimal deliveryLat;

	@NotNull(message = "주소 검색으로 주소를 선택해 주세요.")
	private BigDecimal deliveryLng;

	@NotBlank(message = "하차지 담당자 이름을 입력해 주세요.")
	private String deliveryContactName;

	@NotBlank(message = "하차지 담당자 연락처를 입력해 주세요.")
	@jakarta.validation.constraints.Pattern(regexp = PHONE_REGEX, message = "담당자 연락처는 010-0000-0000 형식으로 입력해 주세요.")
	private String deliveryContactPhone;

	@Size(max = 500, message = "하차지 메모는 500자 이하로 입력해 주세요.")
	private String deliveryMemo;

	// 사용자 입력 경유지 목록. 왕복 납품지의 내부 매핑은 입력 검증 이후 별도로 처리합니다.
	@NotNull
	@Size(max = 1, message = "추가 경유지는 최대 1곳까지 등록할 수 있습니다.")
	private List<@NotNull @Valid ShipmentStopRequest> stops = List.of();
	
	// 화물별 상차 지점과 경유지별 하차 계획. 개수에 따라 견적 계산량이 늘어나므로 최대 MAX_CARGO_ITEMS 개 (REPORT 19)
	@NotNull
	@Size(max = MAX_CARGO_ITEMS, message = "화물은 최대 " + MAX_CARGO_ITEMS + "개까지 입력할 수 있습니다.")
	private List<@NotNull @Valid ShipmentCargoItemRequest> cargoItems = List.of();
	public static final int MAX_CARGO_ITEMS = 50;

	// ===== 화물 =====
	@NotNull(message = "품목을 선택해 주세요.")
	private CargoType cargoType;

	@Size(max = 500, message = "화물 설명은 500자 이하로 입력해 주세요.")
	private String cargoDescription;

	private PackagingType cargoPackagingType;

	@Positive(message = "포장 형태와 수량을 입력해 주세요.")
	private Integer cargoQuantity;

	@DecimalMin(value = "0.01", message = "화물 무게를 확인해 주세요.")
	private BigDecimal cargoWeightKg;

	/** 선택 칸. 넣으면 0 보다 커야 함 (보안 14-5: 음수 · 0 부피 막기, DB 칸 소수 3자리) */
	@DecimalMin(value = "0.001", message = "화물 부피를 확인해 주세요.")
	private BigDecimal cargoVolumeM3;

	@NotNull(message = "온도를 선택해 주세요.")
	private CargoTemperature cargoTemperature;

	private boolean fragile;
	private boolean nonStackable;
	private boolean keepDry;

	/** 1-5 "취급 불가 화물 아님" 확인 체크 */
	@AssertTrue(message = "취급 불가 화물이 아님을 확인해 주세요.")
	private boolean excludedCargoConfirmed;

	// ===== 차량 =====
	/** 모집 기사 수(기사 1명당 차량 1대). 생략한 기존 요청은 1명으로 처리합니다. */
	@NotNull
	@Min(value = 1, message = "모집 기사 수는 1명 이상이어야 합니다.")
	@Max(value = 100, message = "한 번에 모집할 수 있는 기사 수는 최대 100명입니다.")
	private Integer vehicleCount = 1;

	/** null = 차종 무관 */
	private VehicleType requiredVehicleType;

	@NotNull(message = "필요 톤수를 목록에서 선택해 주세요.")
	private BigDecimal requiredTonnage;

	private boolean requiresLift;
	private boolean requiresDriverLoading;

	/** 지도 키가 없을 때 직접 입력 (P2-4 에서 좌표로 자동 계산) */
	@NotNull(message = "거리를 입력해 주세요.")
	@DecimalMin(value = "0.1", message = "거리를 확인해 주세요.")
	private BigDecimal distanceKm;

	// ===== 조건 =====
	@NotNull(message = "결제 방식을 선택해 주세요.")
	private PaymentMethod paymentMethod;

	private boolean urgent;
	private boolean vatIncluded;
	private LoadType loadType;
	/** null = 무관 */
	private VehicleProvisionType vehicleProvisionType;
    /** Explicit count for mixed groups; null preserves legacy provision type semantics. */
    @jakarta.validation.constraints.Min(0)
    @jakarta.validation.constraints.Max(100)
    private Integer providedVehicleCount;
    @jakarta.validation.Valid
    @Size(max=100)
    private java.util.List<com.bootcamp.backend.vehicle.service.CompanyVehicleReservationService.Selection> providedVehicles = java.util.List.of();

    @AssertTrue(message = "회사 제공 차량 수는 모집 기사 수 이하여야 합니다.")
    @com.fasterxml.jackson.annotation.JsonIgnore
    public boolean isProvidedVehicleCountValid() {
        return providedVehicleCount == null || (vehicleCount != null && providedVehicleCount <= vehicleCount);
    }

	// ===== 일정 =====
	@NotNull(message = "상차 희망 시각을 입력해 주세요.")
	private LocalDateTime pickupAt;

	private LocalDateTime deliveryAt;

	private LocalDateTime deliveryDueAt;

	@Size(max = 500, message = "요청 사항은 500자 이하로 입력해 주세요.")
	private String notes;
}
