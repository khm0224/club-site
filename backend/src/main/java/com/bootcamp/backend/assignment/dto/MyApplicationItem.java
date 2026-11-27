package com.bootcamp.backend.assignment.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentApplication;
import com.bootcamp.backend.assignment.entity.ShipmentApplicationStatus;
import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.vehicle.entity.VehicleType;
import com.fasterxml.jackson.annotation.JsonUnwrapped;

/**
 * P3-3 내 지원 목록 한 줄: 지원서 칸(평평하게) + 요청 요약(shipment).
 * shipmentAssignmentId · assignmentStatus = 지원서가 SELECTED 일 때 그 지원서로 만든 배차 (P3-5: PENDING 이면 수락 · 거절),
 * 그 밖에는 null. acceptDeadline = 그 배차가 PENDING 일 때 응답 기한 (10번 #16), 아니면 null
 */
public record MyApplicationItem(
		@JsonUnwrapped ApplicationResponse application,
		ShipmentBrief shipment,
		Long shipmentAssignmentId,
		AssignmentStatus assignmentStatus,
		LocalDateTime acceptDeadline) {

	public record ShipmentBrief(Long shipmentId, String title, String pickupSido, String pickupSigungu,
			String deliverySido, String deliverySigungu, LocalDateTime pickupAt, BigDecimal estimatedFare,
			VehicleType requiredVehicleType, BigDecimal requiredTonnage) {
	}

	/** assignmentOrNull = 이 지원서의 배차 (REJECTED · CANCELLED 제외). 지원서가 SELECTED 가 아니면 무시 */
	public static MyApplicationItem from(ShipmentApplication a, ShipmentAssignment assignmentOrNull) {
		Shipment s = a.getShipment();
		ShipmentAssignment asg = a.getStatus() == ShipmentApplicationStatus.SELECTED ? assignmentOrNull : null;
		return new MyApplicationItem(ApplicationResponse.from(a),
				new ShipmentBrief(s.getShipmentId(), s.getTitle(), s.getPickupSido(), s.getPickupSigungu(),
						s.getDeliverySido(), s.getDeliverySigungu(), s.getPickupAt(), com.bootcamp.backend.common.policy.FeePolicy.driverPay(s.getEstimatedFare()),
						s.getRequiredVehicleType(), s.getRequiredTonnage()),
				asg == null ? null : asg.getShipmentAssignmentId(), asg == null ? null : asg.getStatus(), asg == null ? null : asg.acceptDeadline());
	}
}
