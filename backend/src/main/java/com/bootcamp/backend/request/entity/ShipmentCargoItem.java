package com.bootcamp.backend.request.entity;

import java.math.BigDecimal;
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
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * 화물 항목 - shipment_cargo_items (5-3). 칸 선언만, 등록 · 합계 계산은 P4.
 * 항목 하나 = 한 상차 지점 → 한 하차 지점. 회수 여부와 경유지 참조로 장소를 구분합니다.
 * 서버가 항목으로 shipments.cargo_weight_kg (합계) · max_onboard_weight_kg (구간별 최댓값)를 맞춤.
 * DB 는 (지점, shipment_id) 복합 외래키라 같은 요청의 경유지만 가리킬 수 있음.
 */
@Entity
@Table(name = "shipment_cargo_items")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ShipmentCargoItem {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long cargoItemId;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "shipment_id", nullable = false)
	private Shipment shipment;

	@Column(nullable = false, length = 150)
	private String name;

	@Column(columnDefinition = "text")
	private String description;

	@Column(nullable = false, precision = 10, scale = 2)
	private BigDecimal weightKg;

	@Column(nullable = false)
	private Integer quantity;

	/** 포장 형태와 같은 4개 값 (chk_cargo_item_quantity_unit) */
	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private PackagingType quantityUnit;

	/** NULL = 일반 화물은 최초 상차지, 회수 화물은 최종 납품지 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "pickup_stop_id")
	private ShipmentStop pickupStop;

	/** NULL = 일반 화물은 최종 납품지, 회수 화물은 출발지 복귀 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "delivery_stop_id")
	private ShipmentStop deliveryStop;

	/** 출발지 복귀 시 하차하는 회수 화물 여부. 기본값 false는 기존 납품 화물입니다. */
	@Column(name = "returns_to_origin", nullable = false)
	private boolean returnsToOrigin;

	@Column(nullable = false, updatable = false)
	private LocalDateTime createdAt;
	
	
	
	/**
	 * 상차 지점과 하차 지점이 정해진 화물 항목 한 행을 생성합니다.
	 * 경유지 참조가 null인 경우 회수 여부에 따라 출발지·납품지·복귀지를 해석합니다.
	 */
	@Builder
	private ShipmentCargoItem(Shipment shipment, String name, String description,
			BigDecimal weightKg, Integer quantity, PackagingType quantityUnit,
			ShipmentStop pickupStop, ShipmentStop deliveryStop, boolean returnsToOrigin, LocalDateTime createdAt) {
		this.shipment = shipment;
		this.name = name;
		this.description = description;
		this.weightKg = weightKg;
		this.quantity = quantity;
		this.quantityUnit = quantityUnit;
		this.pickupStop = pickupStop;
		this.deliveryStop = deliveryStop;
		this.returnsToOrigin = returnsToOrigin;
		this.createdAt = createdAt;
	}

	/**
	 * 정기 배송(P5-2): 원본 요청의 화물 항목을 새 요청으로 복사. 지점은 새 요청의 복사된 경유지로 바꿔 연결
	 * 원본의 NULL 지점 참조와 회수 여부를 함께 보존합니다.
	 */
	public static ShipmentCargoItem copyOf(Shipment shipment, ShipmentCargoItem src, ShipmentStop pickupStop,
			ShipmentStop deliveryStop) {
		ShipmentCargoItem i = new ShipmentCargoItem();
		i.shipment = shipment;
		i.name = src.name;
		i.description = src.description;
		i.weightKg = src.weightKg;
		i.quantity = src.quantity;
		i.quantityUnit = src.quantityUnit;
		i.pickupStop = pickupStop;
		i.deliveryStop = deliveryStop;
		i.returnsToOrigin = src.returnsToOrigin;
		i.createdAt = LocalDateTime.now();
		return i;
	}
}
