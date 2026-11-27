package com.bootcamp.backend.recurring.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.bootcamp.backend.recurring.entity.RecurringOfferStatus;
import com.bootcamp.backend.recurring.entity.RecurringShipmentOffer;
import com.bootcamp.backend.request.entity.Shipment;

/** 기사가 받은 정기 운송 우선 제안 (P5-4). 수락하면 바로 배차 확정(ACCEPTED) */
public record RecurringOfferResponse(Long offerId, Long shipmentId, String pickupAddress, String deliveryAddress,
		LocalDateTime pickupAt, BigDecimal requiredTonnage, BigDecimal distanceKm, BigDecimal estimatedFare,
		LocalDateTime offeredAt, LocalDateTime expiresAt, RecurringOfferStatus status) {

	public static RecurringOfferResponse from(RecurringShipmentOffer o) {
		Shipment s = o.getShipment();
		return new RecurringOfferResponse(o.getOfferId(), s.getShipmentId(), s.getPickupAddress(), s.getDeliveryAddress(),
				s.getPickupAt(), s.getRequiredTonnage(), s.getDistanceKm(), com.bootcamp.backend.common.policy.FeePolicy.driverPay(s.getEstimatedFare()), o.getOfferedAt(),
				o.getExpiresAt(), o.getStatus());
	}
}
