package com.bootcamp.backend.recurring.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;

import com.bootcamp.backend.recurring.entity.RecurringShipment;
import com.bootcamp.backend.recurring.entity.RecurringStatus;
import com.bootcamp.backend.recurring.service.RecurringDays;
import com.bootcamp.backend.request.entity.Shipment;

/** 정기 배송 규칙 (P5-1). repeatDays = ["TUE","FRI"], repeatDaysLabel = "화 · 금", pickupTime = "09:00" */
public record RecurringResponse(Long recurringId, Long templateShipmentId, String templateTitle, String pickupArea,
		String deliveryArea, List<String> repeatDays, String repeatDaysLabel, LocalTime pickupTime,
		LocalDate startDate, LocalDate endDate, int vehicleCount, Long preferredDriverId,
		String preferredDriverName, RecurringStatus status, String statusLabel, LocalDateTime createdAt) {

	public static RecurringResponse from(RecurringShipment r) {
		Shipment t = r.getTemplateShipment();
		String pickupArea = t.getPickupSido() + " " + t.getPickupSigungu();
		String deliveryArea = t.getDeliverySido() + " " + t.getDeliverySigungu();
		return new RecurringResponse(r.getRecurringId(), t.getShipmentId(),
				t.getTitle() != null ? t.getTitle() : pickupArea + " → " + deliveryArea, pickupArea, deliveryArea,
				RecurringDays.toList(r.getRepeatDays()), RecurringDays.label(r.getRepeatDays()), r.getPickupTime(),
				r.getStartDate(), r.getEndDate(), r.getVehicleCount(),
				r.getPreferredDriver() == null ? null : r.getPreferredDriver().getDriverId(),
				r.getPreferredDriver() == null ? null : r.getPreferredDriver().getUser().getName(), r.getStatus(),
				r.getStatus().getLabel(), r.getCreatedAt());
	}
}
