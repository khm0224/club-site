package com.bootcamp.backend.request.entity;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.UUID;

import org.hibernate.annotations.ColumnDefault;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.user.entity.Company;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.vehicle.entity.VehicleType;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * 운송 요청 - shipments (ver18). 트럭 1대 분의 요청. 여러 대면 같은 group_id 로 여러 행 (A안).
 *
 * P0 은 칸 선언 + 상태 변경 메서드까지. 입력 검사 · 값 채우기는 담당 파트:
 * 화물 · 주소 · 조건 · 운임 = P2, 경유지 · 왕복 · 최대 동시 적재량 계산 = P4, 정기 배송 칸 = P5.
 * saved_locations · recurring_* 를 가리키는 칸은 id 칸(Long)으로 둠 (엔티티 SavedLocation · RecurringShipment* 는 있음).
 * 연관관계(@ManyToOne)가 필요하면 담당 파트(P2 · P5)가 바꿉니다.
 */
@Entity
@Table(name = "shipments")
@EntityListeners(AuditingEntityListener.class)
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Shipment {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long shipmentId;

	// ===== 공고 · 묶음 · 정기 =====

	/** 공고 제목 (선택). NULL = 목록은 경로로 표시. 빈 문자열 불가 (chk_shipment_title) */
	@Column(length = 255)
	private String title;

	@Enumerated(EnumType.STRING)
	@ColumnDefault("'EXCLUSIVE'")
	@Column(nullable = false, length = 20)
	private LoadType loadType;

	/** NULL = 무관 */
	@Enumerated(EnumType.STRING)
	@Column(length = 20)
	private VehicleProvisionType vehicleProvisionType;

	/** 여러 대 요청을 묶는 공통 ID. 단독 요청은 NULL */
	private UUID groupId;

	@Enumerated(EnumType.STRING)
	@ColumnDefault("'ONE_WAY'")
	@Column(nullable = false, length = 20)
	private TripType tripType;

	/** 정기 배송 규칙 (P5 가 RecurringShipment 연관관계로 바꿈) */
	private Long recurringId;

	/** 정기 배송 회차 (P5) */
	private Long recurringRunId;

	/** 회차 안에서 몇 번째 트럭인지 (P5) */
	private Integer recurringSlotNo;

	// ===== 요청자 =====

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private RequestType requestType;

	/** 실제 요청한 화주 또는 회사 담당자 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "sender_user_id", nullable = false)
	private User senderUser;

	/** 회사 명의 요청이면 그 회사 (chk_shipment_requester) */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "sender_company_id")
	private Company senderCompany;

	/** 실제 등록한 사용자 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "created_by_user_id", nullable = false)
	private User createdByUser;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private RequestChannel requestChannel;

	// ===== 상차지 (출발) =====

	/** 어느 주소록에서 왔는지 (P2 가 SavedLocation 연관관계로 바꿈). 직접 검색이면 NULL */
	private Long pickupLocationId;

	@Column(nullable = false, length = 10)
	private String pickupZonecode;

	@Column(nullable = false, length = 30)
	private String pickupSido;

	@Column(nullable = false, length = 50)
	private String pickupSigungu;

	@Column(nullable = false, precision = 10, scale = 7)
	private BigDecimal pickupLat;

	@Column(nullable = false, precision = 10, scale = 7)
	private BigDecimal pickupLng;

	@Column(nullable = false, length = 255)
	private String pickupAddress;

	@Column(length = 255)
	private String pickupDetailAddress;

	@Column(nullable = false, length = 100)
	private String pickupContactName;

	@Column(nullable = false, length = 20)
	private String pickupContactPhone;

	@Column(columnDefinition = "text")
	private String pickupMemo;

	// ===== 하차지 (최종 도착) =====

	private Long deliveryLocationId;

	@Column(nullable = false, length = 10)
	private String deliveryZonecode;

	@Column(nullable = false, length = 30)
	private String deliverySido;

	@Column(nullable = false, length = 50)
	private String deliverySigungu;

	/** 왕복이면 상차지와 같은 좌표 (chk_shipment_round_trip_return) */
	@Column(nullable = false, precision = 10, scale = 7)
	private BigDecimal deliveryLat;

	@Column(nullable = false, precision = 10, scale = 7)
	private BigDecimal deliveryLng;

	@Column(nullable = false, length = 255)
	private String deliveryAddress;

	@Column(length = 255)
	private String deliveryDetailAddress;

	/** 하차지 담당자(받는 분). 1차 receiver_name */
	@Column(nullable = false, length = 100)
	private String deliveryContactName;

	@Column(nullable = false, length = 20)
	private String deliveryContactPhone;

	@Column(columnDefinition = "text")
	private String deliveryMemo;

	// ===== 화물 =====

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 30)
	private CargoType cargoType;

	/** 품명 자유 입력. 품목이 OTHER 면 필수 */
	@Column(columnDefinition = "text")
	private String cargoDescription;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private PackagingType cargoPackagingType;

	@Column(nullable = false)
	private int cargoQuantity;

	/** 총 화물 무게 (kg). 1차 cargo_weight */
	@Column(nullable = false, precision = 10, scale = 2)
	private BigDecimal cargoWeightKg;

	/** 구간별 최대 동시 적재량 (kg). 직행이면 = 총 무게, 경유지가 있으면 P4 가 계산 */
	@Column(nullable = false, precision = 10, scale = 2)
	private BigDecimal maxOnboardWeightKg;

	@Column(precision = 10, scale = 3)
	private BigDecimal cargoVolumeM3;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private CargoTemperature cargoTemperature;

	@ColumnDefault("false")
	@Column(name = "is_fragile", nullable = false)
	private boolean fragile;

	@ColumnDefault("false")
	@Column(name = "is_non_stackable", nullable = false)
	private boolean nonStackable;

	@ColumnDefault("false")
	@Column(name = "keep_dry", nullable = false)
	private boolean keepDry;

	/** 1-5 "취급 불가 화물 아님" 확인 시각 · 문구 버전 */
	@Column(nullable = false)
	private LocalDateTime excludedCargoConfirmedAt;

	@Column(nullable = false, length = 20)
	private String excludedCargoNoticeVersion;

	// ===== 차량 조건 =====

	/** NULL = 차종 무관 */
	@Enumerated(EnumType.STRING)
	@Column(length = 30)
	private VehicleType requiredVehicleType;

	/** 1.0 / 1.4 / 2.5 / 3.5 / 5.0 / 8.0 / 11.0 / 14.0 / 18.0 / 25.0 중 하나 (필수) */
	@Column(nullable = false, precision = 5, scale = 2)
	private BigDecimal requiredTonnage;

	/** 항상 1 (A안) */
	@ColumnDefault("1")
	@Column(nullable = false)
	private int requiredVehicleCount;

	/** 전체 경로 예상 거리 (km, 0보다 큼) */
	@Column(nullable = false, precision = 8, scale = 1)
	private BigDecimal distanceKm;

	@ColumnDefault("false")
	@Column(nullable = false)
	private boolean requiresLift;

	@ColumnDefault("false")
	@Column(nullable = false)
	private boolean requiresDriverLoading;

	// ===== 일정 =====

	/** 상차 예정 시각 ≥ 등록 시각 + 1시간 (chk_shipment_pickup_lead) */
	@Column(nullable = false)
	private LocalDateTime pickupAt;

	private LocalDateTime deliveryAt;

	private LocalDateTime deliveryDueAt;

	// ===== 운임 · 조건 =====

	/** 서버가 계산한 예상 운임. 1차 estimated_fee(int) */
	@Column(precision = 12, scale = 2)
	private BigDecimal estimatedFare;

	/** 배차 확정 시점의 최종 운임 */
	@Column(precision = 12, scale = 2)
	private BigDecimal agreedFare;

	@ColumnDefault("false")
	@Column(nullable = false)
	private boolean vatIncluded;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private PaymentMethod paymentMethod;

	/** 수금 상태 (fee 브랜치). NULL = 청구 전. 흐름은 PaymentStatus 주석 */
	@Enumerated(EnumType.STRING)
	@Column(length = 20)
	private PaymentStatus paymentStatus;

	/** 관리자가 입금을 확인한 시각 */
	private LocalDateTime paidAt;

	/** 착불 청구 링크 토큰 (/pay/{token}, 로그인 없이 받는 회사가 봄). 착불만 */
	@Column(length = 40, unique = true)
	private String paymentToken;

	@ColumnDefault("false")
	@Column(name = "is_urgent", nullable = false)
	private boolean urgent;

	// ===== 상태 · 메모 =====

	@Enumerated(EnumType.STRING)
	@ColumnDefault("'REQUESTED'")
	@Column(nullable = false, length = 30)
	private ShipmentStatus status;

	/** 요청 사항 (전체 메모). 1차 memo */
	@Column(columnDefinition = "text")
	private String notes;

	/** 등록 시각. 생성자에서 직접 넣음 (@CreatedDate 가 저장 순간 값으로 덮으면 상차 1시간 비교가 어긋날 수 있음) */
	@Column(nullable = false, updatable = false)
	private LocalDateTime requestedAt;

	@LastModifiedDate
	private LocalDateTime updatedAt;

	/**
	 * 새 요청 (REQUESTED). 직행 기준: max_onboard_weight_kg = 총 무게 (경유지가 있으면 P4 가 changeMaxOnboardWeight).
	 * 입력 규칙 검사(톤수 목록 · 무게 ≤ 톤수 · 온도 ↔ 차종 · 상차 1시간 뒤 등)는 서비스(P2)가 먼저 하고, DB CHECK 가 마지막 방어선.
	 * requestedAt 은 감사(@CreatedDate)가 채우지만, chk_shipment_pickup_lead 비교를 위해 생성 시각을 직접 넣음.
	 */
	@Builder
	private Shipment(String title, LoadType loadType, VehicleProvisionType vehicleProvisionType, UUID groupId,
			TripType tripType, RequestType requestType, User senderUser, Company senderCompany, User createdByUser,
			RequestChannel requestChannel, Long pickupLocationId, String pickupZonecode, String pickupSido,
			String pickupSigungu, BigDecimal pickupLat, BigDecimal pickupLng, String pickupAddress,
			String pickupDetailAddress, String pickupContactName, String pickupContactPhone, String pickupMemo,
			Long deliveryLocationId, String deliveryZonecode, String deliverySido, String deliverySigungu,
			BigDecimal deliveryLat, BigDecimal deliveryLng, String deliveryAddress, String deliveryDetailAddress,
			String deliveryContactName, String deliveryContactPhone, String deliveryMemo, CargoType cargoType,
			String cargoDescription, PackagingType cargoPackagingType, int cargoQuantity, BigDecimal cargoWeightKg,
			BigDecimal cargoVolumeM3, CargoTemperature cargoTemperature, boolean fragile, boolean nonStackable,
			boolean keepDry, LocalDateTime excludedCargoConfirmedAt, String excludedCargoNoticeVersion,
			VehicleType requiredVehicleType, BigDecimal requiredTonnage, BigDecimal distanceKm, boolean requiresLift,
			boolean requiresDriverLoading, LocalDateTime pickupAt, LocalDateTime deliveryAt,
			LocalDateTime deliveryDueAt, BigDecimal estimatedFare, boolean vatIncluded, PaymentMethod paymentMethod,
			boolean urgent, String notes) {
		this.title = title;
		this.loadType = loadType == null ? LoadType.EXCLUSIVE : loadType;
		this.vehicleProvisionType = vehicleProvisionType;
		this.groupId = groupId;
		this.tripType = tripType == null ? TripType.ONE_WAY : tripType;
		this.requestType = requestType;
		this.senderUser = senderUser;
		this.senderCompany = senderCompany;
		this.createdByUser = createdByUser;
		this.requestChannel = requestChannel == null ? RequestChannel.WEB : requestChannel;
		this.pickupLocationId = pickupLocationId;
		this.pickupZonecode = pickupZonecode;
		this.pickupSido = pickupSido;
		this.pickupSigungu = pickupSigungu;
		this.pickupLat = pickupLat;
		this.pickupLng = pickupLng;
		this.pickupAddress = pickupAddress;
		this.pickupDetailAddress = pickupDetailAddress;
		this.pickupContactName = pickupContactName;
		this.pickupContactPhone = pickupContactPhone;
		this.pickupMemo = pickupMemo;
		this.deliveryLocationId = deliveryLocationId;
		this.deliveryZonecode = deliveryZonecode;
		this.deliverySido = deliverySido;
		this.deliverySigungu = deliverySigungu;
		this.deliveryLat = deliveryLat;
		this.deliveryLng = deliveryLng;
		this.deliveryAddress = deliveryAddress;
		this.deliveryDetailAddress = deliveryDetailAddress;
		this.deliveryContactName = deliveryContactName;
		this.deliveryContactPhone = deliveryContactPhone;
		this.deliveryMemo = deliveryMemo;
		this.cargoType = cargoType;
		this.cargoDescription = cargoDescription;
		this.cargoPackagingType = cargoPackagingType;
		this.cargoQuantity = cargoQuantity;
		this.cargoWeightKg = cargoWeightKg;
		this.maxOnboardWeightKg = cargoWeightKg;
		this.cargoVolumeM3 = cargoVolumeM3;
		this.cargoTemperature = cargoTemperature;
		this.fragile = fragile;
		this.nonStackable = nonStackable;
		this.keepDry = keepDry;
		this.excludedCargoConfirmedAt = excludedCargoConfirmedAt;
		this.excludedCargoNoticeVersion = excludedCargoNoticeVersion;
		this.requiredVehicleType = requiredVehicleType;
		this.requiredTonnage = requiredTonnage;
		this.requiredVehicleCount = 1;
		this.distanceKm = distanceKm;
		this.requiresLift = requiresLift;
		this.requiresDriverLoading = requiresDriverLoading;
		this.pickupAt = pickupAt;
		this.deliveryAt = deliveryAt;
		this.deliveryDueAt = deliveryDueAt;
		this.estimatedFare = estimatedFare;
		this.vatIncluded = vatIncluded;
		this.paymentMethod = paymentMethod;
		// 선불은 입금 확인 전까지 모집하지 않음, 착불은 받는 회사에 보낼 청구 링크를 처음부터 만들어 둠
		this.paymentStatus = paymentMethod == PaymentMethod.PREPAID ? PaymentStatus.WAITING : null;
		this.paymentToken = paymentMethod == PaymentMethod.COD ? UUID.randomUUID().toString().replace("-", "") : null;
		this.urgent = urgent;
		this.notes = notes;
		this.status = ShipmentStatus.REQUESTED;
		this.requestedAt = LocalDateTime.now();
	}

	/**
	 * 정기 배송이 원본 요청(template)을 복사해 만드는 새 요청 (P5-2). 조건 · 주소 · 화물 · 차량 · 운임은 그대로,
	 * 상차 시각은 회차 날짜 + 확정 시각, 하차 시각은 원본과 같은 간격으로 밀어서(shift) 복사.
	 * 요청자는 원본의 요청자 그대로, 등록한 사람(createdBy) = 규칙을 만든 사람, 1-5 확인 기록 = 규칙의 값.
	 * 묶음(groupId) · 규칙 · 회차 · 순번은 필수 (chk_shipment_recurrence_link)
	 */
	public static Shipment recurringCopy(Shipment t, UUID groupId, Long recurringId, Long recurringRunId, int slotNo,
			User createdBy, LocalDateTime excludedCargoConfirmedAt, String excludedCargoNoticeVersion,
			LocalDateTime pickupAt, Duration shift) {
		Shipment s = Shipment.builder().title(t.title).loadType(t.loadType).vehicleProvisionType(t.vehicleProvisionType)
				.groupId(groupId).tripType(t.tripType).requestType(t.requestType).senderUser(t.senderUser)
				.senderCompany(t.senderCompany).createdByUser(createdBy).requestChannel(RequestChannel.OTHER)
				.pickupLocationId(t.pickupLocationId).pickupZonecode(t.pickupZonecode).pickupSido(t.pickupSido)
				.pickupSigungu(t.pickupSigungu).pickupLat(t.pickupLat).pickupLng(t.pickupLng)
				.pickupAddress(t.pickupAddress).pickupDetailAddress(t.pickupDetailAddress)
				.pickupContactName(t.pickupContactName).pickupContactPhone(t.pickupContactPhone)
				.pickupMemo(t.pickupMemo).deliveryLocationId(t.deliveryLocationId)
				.deliveryZonecode(t.deliveryZonecode).deliverySido(t.deliverySido)
				.deliverySigungu(t.deliverySigungu).deliveryLat(t.deliveryLat).deliveryLng(t.deliveryLng)
				.deliveryAddress(t.deliveryAddress).deliveryDetailAddress(t.deliveryDetailAddress)
				.deliveryContactName(t.deliveryContactName).deliveryContactPhone(t.deliveryContactPhone)
				.deliveryMemo(t.deliveryMemo).cargoType(t.cargoType).cargoDescription(t.cargoDescription)
				.cargoPackagingType(t.cargoPackagingType).cargoQuantity(t.cargoQuantity)
				.cargoWeightKg(t.cargoWeightKg).cargoVolumeM3(t.cargoVolumeM3).cargoTemperature(t.cargoTemperature)
				.fragile(t.fragile).nonStackable(t.nonStackable).keepDry(t.keepDry)
				.excludedCargoConfirmedAt(excludedCargoConfirmedAt)
				.excludedCargoNoticeVersion(excludedCargoNoticeVersion).requiredVehicleType(t.requiredVehicleType)
				.requiredTonnage(t.requiredTonnage).distanceKm(t.distanceKm).requiresLift(t.requiresLift)
				.requiresDriverLoading(t.requiresDriverLoading).pickupAt(pickupAt)
				.deliveryAt(t.deliveryAt == null ? null : t.deliveryAt.plus(shift))
				.deliveryDueAt(t.deliveryDueAt == null ? null : t.deliveryDueAt.plus(shift))
				.estimatedFare(t.estimatedFare).vatIncluded(t.vatIncluded).paymentMethod(t.paymentMethod)
				.urgent(t.urgent).notes(t.notes).build();
		s.maxOnboardWeightKg = t.maxOnboardWeightKg; // 경유지가 있는 원본의 구간별 최대 적재량 (P4)
		s.recurringId = recurringId;
		s.recurringRunId = recurringRunId;
		s.recurringSlotNo = slotNo;
		return s;
	}

	/** 경유지가 있을 때 화물 항목으로 계산한 구간별 최대 동시 적재량 (P4-1) */
	public void changeMaxOnboardWeight(BigDecimal maxOnboardWeightKg) {
		this.maxOnboardWeightKg = maxOnboardWeightKg;
	}

	// ===== 상태 변경 (2차_내용 0-3 "요청 ↔ 배차 연결 규칙"). 이력(B1)은 서비스가 같은 트랜잭션에서 기록 =====

	/** 배차 생성 (PENDING · ACCEPTED): REQUESTED → ASSIGNED (다른 기사에게 안 보임) */
	public void assign() {
		if (status != ShipmentStatus.REQUESTED) {
			throw BusinessException.conflict("이미 배차된 요청입니다.");
		}
		status = ShipmentStatus.ASSIGNED;
	}

	/** 배차 PICKED_UP: ASSIGNED → PICKED_UP */
	public void markPickedUp() {
		requireStatus(ShipmentStatus.ASSIGNED);
		status = ShipmentStatus.PICKED_UP;
	}

	/** 배차 DELIVERED (최종 하차): PICKED_UP → DELIVERED */
	public void markDelivered() {
		requireStatus(ShipmentStatus.PICKED_UP);
		status = ShipmentStatus.DELIVERED;
		if (paymentMethod == PaymentMethod.COD) {
			bill(); // 착불: 물건을 받은 회사가 이제 낼 차례
		}
	}

	/** 화주 완료 확인: DELIVERED → COMPLETED (P4) */
	public void complete() {
		requireStatus(ShipmentStatus.DELIVERED);
		status = ShipmentStatus.COMPLETED;
		bill(); // 인수증 후불: 완료 확인 때 화주에게 청구 (착불 · 선불은 이미 청구돼 있음)
	}

	/** 배차 REJECTED · CANCELLED: ASSIGNED → REQUESTED (다시 공개). 상차 시각이 지났는지는 서비스가 확인 (M1) */
	public void reopen() {
		requireStatus(ShipmentStatus.ASSIGNED);
		status = ShipmentStatus.REQUESTED;
	}

	/** 화주 취소: REQUESTED 일 때만 → CANCELLED (사유는 이력에, 4-2 B1) */
	public void cancelByRequester() {
		if (status != ShipmentStatus.REQUESTED) {
			throw BusinessException.badRequest("배차 대기 중인 요청만 취소할 수 있습니다.");
		}
		status = ShipmentStatus.CANCELLED;
	}

    public void changeDeliveryAt(LocalDateTime at) { this.deliveryAt=at; }
	public boolean isOwnedBy(Long userId) {
		return senderUser.getUserId().equals(userId);
	}

	/** 공개 목록 조건 (M1 · M5): REQUESTED 이고 상차 시각이 안 지남 */
	public boolean isOpenAt(LocalDateTime now) {
		return status == ShipmentStatus.REQUESTED && pickupAt.isAfter(now) && !awaitingPrepayment();
	}

	/** 선불인데 아직 입금 확인 전 → 기사 모집 · 지원 · 직접 배차 안 됨 */
	public boolean awaitingPrepayment() {
		return paymentMethod == PaymentMethod.PREPAID && paymentStatus == PaymentStatus.WAITING;
	}

	/** 청구 금액 = 운임 (배차 때 정한 운임, 없으면 예상 운임). 수수료 포함, 화주 · 착불 수하인이 내는 돈 */
	public BigDecimal chargeAmount() {
		return agreedFare != null ? agreedFare : estimatedFare;
	}

	/** 청구 시작 (아직 청구 전일 때만 입금 대기로) */
	public void bill() {
		if (paymentStatus == null) {
			paymentStatus = PaymentStatus.WAITING;
		}
	}

	/** 관리자 입금 확인. 이미 확인했으면 그대로 (같은 묶음의 선불을 한 번에 확인할 때 겹쳐도 됨) */
	public void markPaid(LocalDateTime now) {
		if (paymentStatus == PaymentStatus.PAID) {
			return;
		}
		paymentStatus = PaymentStatus.PAID;
		paidAt = now;
	}

	private void requireStatus(ShipmentStatus expected) {
		if (status != expected) {
			throw BusinessException.badRequest(
					"요청이 '" + expected.getLabel() + "' 상태가 아닙니다. (현재: " + status.getLabel() + ")");
		}
	}
}
