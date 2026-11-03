package com.bootcamp.backend.user.entity;

import java.time.LocalDate;
import java.time.LocalTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** 기사 추가 정보 - drivers (users 와 1:1) */
@Entity
@Table(name = "drivers")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Driver {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long driverId;

	@OneToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "user_id", nullable = false, unique = true)
	private User user;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private DriverType driverType;

	@Column(length = 100)
	private String mainLocation;

	@Column(length = 50)
	private String licenseNumber;

	private LocalDate licenseExpiryDate;

	/** 지금 배차 가능 여부. false 면 요청 수락 불가 */
	@Column(name = "is_drivable", nullable = false)
	private boolean drivable;

	private LocalTime preferredStartTime;

	private LocalTime preferredEndTime;

	@Column(length = 255)
	private String profileImagePath;

	@Builder
	private Driver(User user, DriverType driverType, String mainLocation, String licenseNumber,
			LocalDate licenseExpiryDate, LocalTime preferredStartTime, LocalTime preferredEndTime) {
		this.user = user;
		this.driverType = driverType == null ? DriverType.DIRECT : driverType;
		this.mainLocation = mainLocation;
		this.licenseNumber = licenseNumber;
		this.licenseExpiryDate = licenseExpiryDate;
		this.preferredStartTime = preferredStartTime;
		this.preferredEndTime = preferredEndTime;
		this.drivable = true;
	}

	public void changeDrivable(boolean drivable) {
		this.drivable = drivable;
	}
}
