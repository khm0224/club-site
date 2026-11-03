package com.bootcamp.backend.vehicle.entity;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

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

/** 차량 - vehicles. 1차는 기사 본인 차량(owner_type = USER)만 사용합니다. */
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

	@Column(nullable = false, precision = 5, scale = 2)
	private BigDecimal tonnage;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private VehicleStatus status;

	@CreatedDate
	@Column(nullable = false, updatable = false)
	private LocalDateTime createdAt;

	/** 기사 개인 차량 등록 */
	public static Vehicle ofDriver(User owner, String plateNumber, VehicleType vehicleType, BigDecimal tonnage) {
		Vehicle v = new Vehicle();
		v.ownerType = OwnerType.USER;
		v.ownerUser = owner;
		v.plateNumber = plateNumber;
		v.vehicleType = vehicleType;
		v.tonnage = tonnage;
		v.status = VehicleStatus.AVAILABLE;
		return v;
	}

	public void changeStatus(VehicleStatus status) {
		this.status = status;
	}

	/** 요청 조건(차종 · 최소 톤수)을 만족하는 운행 가능 차량인지 */
	public boolean canCarry(VehicleType requiredType, BigDecimal requiredTonnage) {
		if (status != VehicleStatus.AVAILABLE) {
			return false;
		}
		if (requiredType != null && requiredType != vehicleType) {
			return false;
		}
		return requiredTonnage == null || tonnage.compareTo(requiredTonnage) >= 0;
	}
}
