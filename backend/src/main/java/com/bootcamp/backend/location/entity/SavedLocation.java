package com.bootcamp.backend.location.entity;

import java.math.BigDecimal;

import com.bootcamp.backend.common.entity.BaseTimeEntity;
import com.bootcamp.backend.user.entity.Company;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.vehicle.entity.OwnerType;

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
 * 주소록 - saved_locations (3-6). 칸 선언만, 등록 · 수정 · 요청에 불러오기는 P2.
 * 요청에는 주소 · 담당자 · 메모 · 우편번호를 복사해 저장하고 shipments.pickup_location_id 로 출처만 남김.
 * DB 규칙: owner_type 과 소유자 칸 하나가 짝 (chk_saved_location_owner, 차량과 같은 USER / COMPANY).
 */
@Entity
@Table(name = "saved_locations")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class SavedLocation extends BaseTimeEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long locationId;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private OwnerType ownerType;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "owner_company_id")
	private Company ownerCompany;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "owner_user_id")
	private User ownerUser;

	/** 주소록 이름 (예: 평택 물류센터) */
	@Column(nullable = false, length = 150)
	private String name;

	@Column(nullable = false, length = 255)
	private String address;

	@Column(length = 255)
	private String detailAddress;

	/** 주소 검색 결과. 요청에 복사되므로 필수 */
	@Column(nullable = false, length = 10)
	private String zonecode;

	@Column(nullable = false, length = 30)
	private String sido;

	@Column(nullable = false, length = 50)
	private String sigungu;

	@Column(nullable = false, precision = 10, scale = 7)
	private BigDecimal lat;

	@Column(nullable = false, precision = 10, scale = 7)
	private BigDecimal lng;

	@Column(length = 100)
	private String contactName;

	@Column(length = 20)
	private String contactPhone;

	@Column(name = "has_forklift", nullable = false)
	private boolean forklift;

	/** 들어갈 수 있는 최대 톤수 (없으면 제한 없음) */
	@Column(precision = 5, scale = 2)
	private BigDecimal maxVehicleTonnage;

	@Column(columnDefinition = "text")
	private String notes;

	@Column(name = "is_favorite", nullable = false)
	private boolean favorite;
}
