package com.bootcamp.backend.recurring.entity;

import java.time.LocalDateTime;

import org.hibernate.annotations.ColumnDefault;

import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.entity.User;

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
 * 우선 기사 제안 - recurring_shipment_offers (5-2). 칸 선언만, 제안 · 수락 · 만료 처리는 P5.
 * 정기 요청(recurring_id 있음)에만 만듦. 같은 요청에 PENDING 제안은 1건 (ux_recurring_pending_offer).
 * 수락과 배차 생성은 한 트랜잭션. DB 규칙: ACCEPTED ⇔ 배차 있음, 응답 · 마감 시각 짝 (chk_offer_*).
 */
@Entity
@Table(name = "recurring_shipment_offers")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class RecurringShipmentOffer {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long offerId;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "shipment_id", nullable = false)
	private Shipment shipment;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "driver_id", nullable = false)
	private Driver driver;

	@Column(nullable = false)
	private LocalDateTime offeredAt;

	@Column(nullable = false)
	private LocalDateTime expiresAt;

	@Enumerated(EnumType.STRING)
	@ColumnDefault("'PENDING'")
	@Column(nullable = false, length = 20)
	private RecurringOfferStatus status;

	/** 수락 · 거절한 시각 */
	private LocalDateTime respondedAt;

	/** PENDING 이 끝난 시각 (수락 · 거절 · 만료 · 취소) */
	private LocalDateTime closedAt;

	/** 수락으로 만든 배차 (ACCEPTED 일 때만) */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "shipment_assignment_id")
	private ShipmentAssignment shipmentAssignment;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "created_by_user_id")
	private User createdByUser;

	/** 새 제안 (PENDING). 자동 생성이 만드는 제안은 만든 사람 없음(null). expiresAt > offeredAt (chk_offer_deadline) 은 서비스가 보장 */
	public static RecurringShipmentOffer create(Shipment shipment, Driver driver, LocalDateTime offeredAt,
			LocalDateTime expiresAt) {
		RecurringShipmentOffer o = new RecurringShipmentOffer();
		o.shipment = shipment;
		o.driver = driver;
		o.offeredAt = offeredAt;
		o.expiresAt = expiresAt;
		o.status = RecurringOfferStatus.PENDING;
		return o;
	}

	public boolean isPending() {
		return status == RecurringOfferStatus.PENDING;
	}

	/** 기한이 지났는지 (정각 포함). PENDING 인 채 지난 제안은 스케줄러가 EXPIRED 로 닫기 전에도 "끝난 것"으로 봄 */
	public boolean isExpiredAt(LocalDateTime now) {
		return !now.isBefore(expiresAt);
	}

	/** 수락: ACCEPTED ⇔ 배차 있음 (chk_offer_assignment), 응답 시각은 기한 안 (chk_offer_response) */
	public void accept(ShipmentAssignment assignment, LocalDateTime now) {
		this.status = RecurringOfferStatus.ACCEPTED;
		this.shipmentAssignment = assignment;
		this.respondedAt = now;
		this.closedAt = now;
	}

	public void reject(LocalDateTime now) {
		this.status = RecurringOfferStatus.REJECTED;
		this.respondedAt = now;
		this.closedAt = now;
	}

	/** 요청이 취소되는 등으로 제안이 필요 없어짐: 응답 시각 없이 닫음 (chk_offer_response · chk_offer_closed) */
	public void cancel(LocalDateTime now) {
		this.status = RecurringOfferStatus.CANCELLED;
		this.closedAt = now;
	}

	/** 기한 만료: 닫은 시각 ≥ 기한 (chk_offer_expiry) */
	public void expire(LocalDateTime now) {
		this.status = RecurringOfferStatus.EXPIRED;
		this.closedAt = now.isBefore(expiresAt) ? expiresAt : now;
	}
}
