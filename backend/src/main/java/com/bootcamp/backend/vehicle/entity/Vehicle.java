package com.bootcamp.backend.vehicle.entity;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import org.hibernate.annotations.ColumnDefault;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import com.bootcamp.backend.common.entity.VerificationStatus;
import com.bootcamp.backend.user.entity.Company;
import com.bootcamp.backend.user.entity.User;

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
import lombok.Getter;
import lombok.NoArgsConstructor;

/** 차량 - vehicles. 법적 명의 기준: 본인 명의 = USER, 운송사 명의(회사 차 · 지입 차) = COMPANY + vehicle_assignments */
@Entity
@Table(name = "vehicles")
@EntityListeners(AuditingEntityListener.class)
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Vehicle {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long vehicleId;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private OwnerType ownerType;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "owner_user_id")
	private User ownerUser;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "owner_company_id")
	private Company ownerCompany;

	@Column(nullable = false, unique = true, length = 20)
	private String plateNumber;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 30)
	private VehicleType vehicleType;

	/** 등록증의 실제 톤수 그대로 (요청 톤수 10개 목록과 별개) */
	@Column(nullable = false, precision = 5, scale = 2)
	private BigDecimal tonnage;

	/** 적재함 길이 · 폭 · 높이 (cm, 선택) */
	@Column(precision = 8, scale = 2)
	private BigDecimal cargoLengthCm;

	@Column(precision = 8, scale = 2)
	private BigDecimal cargoWidthCm;

	@Column(precision = 8, scale = 2)
	private BigDecimal cargoHeightCm;

	/** 리프트(파워게이트) 장착 여부 (3-3, P3-7). 요청의 requires_lift 와 비교는 P3-2 */
	@ColumnDefault("false")
	@Column(name = "has_lift", nullable = false)
	private boolean lift;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private VehicleStatus status;

	/** APPROVED 인 차만 수락에 사용 */
	@Enumerated(EnumType.STRING)
	@ColumnDefault("'NOT_APPROVED'")
	@Column(nullable = false, length = 20)
	private VerificationStatus verificationStatus = VerificationStatus.NOT_APPROVED;

	private LocalDateTime verifiedAt;

	/** 승인한 관리자. null = 시스템 자동 승인 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "verified_by_user_id")
	private User verifiedByUser;

	@CreatedDate
	@Column(nullable = false, updatable = false)
	private LocalDateTime createdAt;

	@LastModifiedDate
	private LocalDateTime updatedAt;

	/** 본인 명의 차 (개인 · 혼합 기사) */
	public static Vehicle ofDriver(User owner, String plateNumber, VehicleType vehicleType, BigDecimal tonnage) {
		Vehicle v = base(plateNumber, vehicleType, tonnage);
		v.changeOwnerToUser(owner);
		return v;
	}

	/** 운송사 명의 차 (회사 차 · 지입 차). 기사 연결은 VehicleAssignment 로 */
	public static Vehicle ofCompany(Company owner, String plateNumber, VehicleType vehicleType, BigDecimal tonnage) {
		Vehicle v = base(plateNumber, vehicleType, tonnage);
		v.changeOwnerToCompany(owner);
		return v;
	}

	private static Vehicle base(String plateNumber, VehicleType vehicleType, BigDecimal tonnage) {
		Vehicle v = new Vehicle();
		v.plateNumber = plateNumber;
		v.vehicleType = vehicleType;
		v.tonnage = tonnage;
		v.status = VehicleStatus.AVAILABLE;
		return v;
	}

	/** owner_type 과 두 소유자 칸을 항상 같이 바꿈 (chk_vehicle_owner) */
	public void changeOwnerToUser(User owner) {
		this.ownerType = OwnerType.USER;
		this.ownerUser = owner;
		this.ownerCompany = null;
	}

	public void changeOwnerToCompany(Company owner) {
		this.ownerType = OwnerType.COMPANY;
		this.ownerCompany = owner;
		this.ownerUser = null;
	}

	/** 미승인 차 인수 때 registry 와 일치한 제원으로 덮어씀 (7단계 5번) */
	public void changeSpec(VehicleType vehicleType, BigDecimal tonnage) {
		this.vehicleType = vehicleType;
		this.tonnage = tonnage;
	}

	/** 리프트 · 적재함 크기 (P3-7). 크기는 null = 입력 안 함 */
	public void changeDetails(boolean lift, BigDecimal cargoLengthCm, BigDecimal cargoWidthCm,
			BigDecimal cargoHeightCm) {
		this.lift = lift;
		this.cargoLengthCm = cargoLengthCm;
		this.cargoWidthCm = cargoWidthCm;
		this.cargoHeightCm = cargoHeightCm;
	}

	public void approve() {
		this.verificationStatus = VerificationStatus.APPROVED;
		this.verifiedAt = LocalDateTime.now();
		this.verifiedByUser = null;
	}

	public boolean isApproved() {
		return verificationStatus == VerificationStatus.APPROVED;
	}

	public void approve(User approver) {
		approve();
		this.verifiedByUser = approver;
	}

	public void requireReapproval() {
		this.verificationStatus = VerificationStatus.NOT_APPROVED;
		this.verifiedAt = null;
		this.verifiedByUser = null;
	}

	public void changeStatus(VehicleStatus status) {
		this.status = status;
	}

	/**
	 * 요청 조건을 만족하는 운행 가능(AVAILABLE) 차량인지 (P3-2 ①②③). 저장소 조회 없는 순수 검사.
	 * 무관(null)은 운송 온도 조건 안에서 허용. 전용 차량 간 대체는 금지하고 같은 형태의 겸용 차량만 양쪽 저온 요청에 허용한다.
	 * 톤수 ≥ 요청 톤수, 리프트 필요 → has_lift. 승인 여부는 호출하는 쪽(EligibilityService)이 봅니다.
	 */
	public boolean canCarry(VehicleType requiredType, BigDecimal requiredTonnage, boolean requiresLift) {
		return canCarry(requiredType, requiredTonnage, requiresLift, null);
	}

	public boolean canCarry(VehicleType requiredType, BigDecimal requiredTonnage, boolean requiresLift,
			com.bootcamp.backend.request.entity.CargoTemperature temperature) {
		if (status != VehicleStatus.AVAILABLE) {
			return false;
		}
		if (!vehicleType.supportsTemperature(temperature) || !substitutes(requiredType)) {
			return false;
		}
		if (requiresLift && !lift) {
			return false;
		}
		return requiredTonnage == null || tonnage.compareTo(requiredTonnage) >= 0;
	}

	private boolean substitutes(VehicleType requiredType) {
		if (requiredType == null || requiredType == vehicleType) {
			return true;
		}
		return switch (requiredType) {
			case BOX -> vehicleType == VehicleType.WING_BODY;
			case REFRIGERATED, FREEZER -> vehicleType == VehicleType.DUAL_TEMP_BOX;
			case REFRIGERATED_WING_BODY, FREEZER_WING_BODY -> vehicleType == VehicleType.DUAL_TEMP_WING_BODY;
			default -> false;
		};
	}
}
