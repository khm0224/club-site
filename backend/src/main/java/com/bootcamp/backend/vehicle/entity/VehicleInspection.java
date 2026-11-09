package com.bootcamp.backend.vehicle.entity;

import java.time.LocalDate;
import java.time.LocalDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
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

/**
 * 차량 정기검사 · 보험 만료 기록 - vehicle_inspections. 칸 선언만, 기능은 3차 (2차_내용 "이번에 안 하는 것").
 * inspection_type 은 DB에 CHECK 가 없어서 문자열로 둠 (값 목록은 3차에서 정함).
 */
@Entity
@Table(name = "vehicle_inspections")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class VehicleInspection {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long inspectionId;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "vehicle_id", nullable = false)
	private Vehicle vehicle;

	@Column(nullable = false, length = 30)
	private String inspectionType;

	@Column(nullable = false)
	private LocalDate inspectionDate;

	private LocalDate expiryDate;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private InspectionResult result;

	@Column(columnDefinition = "text")
	private String notes;

	@Column(nullable = false, updatable = false)
	private LocalDateTime createdAt;
}
