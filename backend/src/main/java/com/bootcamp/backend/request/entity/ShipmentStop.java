package com.bootcamp.backend.request.entity;

import java.math.BigDecimal;
import java.time.Duration;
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
 * 경유지 - shipment_stops (5-3). 칸 선언만, 등록 · 검사는 P4.
 * 출발지 · 최종 도착지는 shipments 에 있고 중간 경유지만 여기 (요청당 seq 1, 2 최대 2곳, ux_shipment_stop_seq).
 * 왕복이면 실제 도착지가 경유지 1. 같은 방문의 하차 + 상차는 BOTH 하나로.
 */
@Entity
@Table(name = "shipment_stops")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ShipmentStop {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long stopId;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "shipment_id", nullable = false)
	private Shipment shipment;

	/** 1 또는 2 (chk_stop_seq) */
	@Column(nullable = false)
	private Integer seq;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private StopType stopType;

	@Column(nullable = false, length = 255)
	private String address;

	@Column(length = 255)
	private String detailAddress;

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

	@Column(nullable = false, length = 100)
	private String contactName;

	@Column(nullable = false, length = 20)
	private String contactPhone;

	@Column(columnDefinition = "text")
	private String memo;

	/** 이 경유지에 도착할 예정 시각 */
	@Column(nullable = false)
	private LocalDateTime scheduledAt;
	
	
	/**
	 * 운송 요청 등록 시 경유지 한 곳을 생성합니다.
	 * shipment는 이 경유지가 속한 운송 요청입니다.
	 * seq는 서비스에서 경유지 목록 순서에 따라 1부터 부여합니다.
	 * stopId는 DB가 생성합니다.
	 */
	
	@Builder
	private ShipmentStop(Shipment shipment, Integer seq, StopType stopType,
			String address, String detailAddress, String zonecode,
			String sido, String sigungu, BigDecimal lat, BigDecimal lng,
			String contactName, String contactPhone, String memo,
			LocalDateTime scheduledAt) {
		this.shipment = shipment;
		this.seq = seq;
		this.stopType = stopType;
		this.address = address;
		this.detailAddress = detailAddress;
		this.zonecode = zonecode;
		this.sido = sido;
		this.sigungu = sigungu;
		this.lat = lat;
		this.lng = lng;
		this.contactName = contactName;
		this.contactPhone = contactPhone;
		this.memo = memo;
		this.scheduledAt = scheduledAt;
	}

	/** 정기 배송(P5-2): 원본 요청의 경유지를 새 요청으로 복사. 도착 예정 시각은 원본과 같은 간격으로 밀어서(shift) */
	public static ShipmentStop copyOf(Shipment shipment, ShipmentStop src, Duration shift) {
		ShipmentStop s = new ShipmentStop();
		s.shipment = shipment;
		s.seq = src.seq;
		s.stopType = src.stopType;
		s.address = src.address;
		s.detailAddress = src.detailAddress;
		s.zonecode = src.zonecode;
		s.sido = src.sido;
		s.sigungu = src.sigungu;
		s.lat = src.lat;
		s.lng = src.lng;
		s.contactName = src.contactName;
		s.contactPhone = src.contactPhone;
		s.memo = src.memo;
		s.scheduledAt = src.scheduledAt.plus(shift);
		return s;
	}
}
