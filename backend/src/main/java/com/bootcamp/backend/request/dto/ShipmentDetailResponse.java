package com.bootcamp.backend.request.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.file.ProfileImageUrls;
import com.bootcamp.backend.request.entity.LoadType;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStop;
import com.bootcamp.backend.request.entity.ShipmentCargoItem;
import com.bootcamp.backend.request.entity.PackagingType;
import com.bootcamp.backend.request.entity.StopType;
import com.bootcamp.backend.request.entity.VehicleProvisionType;
import com.bootcamp.backend.vehicle.entity.Vehicle;
import com.bootcamp.backend.vehicle.entity.VehicleType;
import com.fasterxml.jackson.annotation.JsonUnwrapped;

/** 요청 상세 (화주용). 배차가 있으면 assignment 에 기사 · 차량 · 진행 시각이 들어갑니다. */
public record ShipmentDetailResponse(
		@JsonUnwrapped ShipmentSummary shipment,
		String pickupContactName,
		String pickupContactPhone,
		String deliveryContactName,
		String deliveryContactPhone,
		LoadType loadType,
		VehicleProvisionType vehicleProvisionType,
		boolean requiresDriverLoading,
		boolean vatIncluded,
		BigDecimal agreedFare,
		LocalDateTime deliveryAt,
		AssignmentInfo assignment,
		BigDecimal maxOnboardWeightKg,
		List<StopInfo> stops,
		List<CargoInfo> cargoItems,
		List<ShipmentSummary> groupRequests,
		long confirmedVehicleCount, String pickupZonecode, String deliveryZonecode,
        BigDecimal pickupLat, BigDecimal pickupLng, BigDecimal deliveryLat, BigDecimal deliveryLng,
        com.bootcamp.backend.vehicle.service.CompanyVehicleReservationService.Reserved providedVehicle,
        com.bootcamp.backend.request.service.DeliveryEstimateStore.Estimate deliveryEstimate,
        /** 결제 · 수금 (fee 브랜치): 화주가 내는 금액 = 운임(수수료 포함), 상태, 착불 청구 링크 토큰 */
        com.bootcamp.backend.settlement.dto.PaymentInfo payment) {

	/** 담당자 정보가 포함되므로 화주 소유권 검사를 통과한 상세 응답에서만 사용합니다. */
	public record StopInfo(Long stopId, int seq, StopType stopType, String address, String detailAddress,
			String contactName, String contactPhone, String memo, LocalDateTime scheduledAt,
            String zonecode, String sido, String sigungu, BigDecimal lat, BigDecimal lng) {
		public static StopInfo from(ShipmentStop stop) {
			return new StopInfo(stop.getStopId(), stop.getSeq(), stop.getStopType(), stop.getAddress(),
					stop.getDetailAddress(), stop.getContactName(), stop.getContactPhone(), stop.getMemo(), stop.getScheduledAt(), stop.getZonecode(), stop.getSido(), stop.getSigungu(), stop.getLat(), stop.getLng());
		}
	}

	/** 지점 ID가 null인 경우 회수 여부와 함께 출발·납품·복귀 장소를 해석합니다. */
	public record CargoInfo(Long cargoItemId, String name, String description, PackagingType quantityUnit,
			int quantity, BigDecimal weightKg, Long pickupStopId, Long deliveryStopId, boolean returnsToOrigin) {
		public static CargoInfo from(ShipmentCargoItem item) {
			return new CargoInfo(item.getCargoItemId(), item.getName(), item.getDescription(), item.getQuantityUnit(),
					item.getQuantity(), item.getWeightKg(), item.getPickupStop() == null ? null : item.getPickupStop().getStopId(),
					item.getDeliveryStop() == null ? null : item.getDeliveryStop().getStopId(), item.isReturnsToOrigin());
		}
	}

	/**
	 * 배차 정보 (1차 DispatchInfo). acceptDeadline = PENDING 일 때 기사 응답 기한 (10번 #16, 계산 값), 아니면 null
	 * driverProfileImageUrl = 기사 프로필 사진 주소 (3차 A1, 없으면 null)
	 */
	public record AssignmentInfo(Long shipmentAssignmentId, AssignmentStatus status, Long driverId, String driverName,
			String driverPhone, String plateNumber, VehicleType vehicleType, BigDecimal tonnage,
			LocalDateTime assignedAt, LocalDateTime acceptedAt, LocalDateTime departedAt, LocalDateTime pickedUpAt,
			LocalDateTime deliveredAt, LocalDateTime endedAt, LocalDateTime acceptDeadline,
			String driverProfileImageUrl) {

		public static AssignmentInfo from(ShipmentAssignment a) {
			Vehicle v = a.getVehicle();
			return new AssignmentInfo(a.getShipmentAssignmentId(), a.getStatus(), a.getDriver().getDriverId(),
					a.getDriver().getUser().getName(), a.getDriver().getUser().getPhone(),
					v.getPlateNumber(), v.getVehicleType(), v.getTonnage(),
					a.getAssignedAt(), a.getAcceptedAt(), a.getDepartedAt(), a.getPickedUpAt(), a.getDeliveredAt(),
					a.getEndedAt(), a.acceptDeadline(), ProfileImageUrls.of(a.getDriver().getProfileImagePath()));
		}
	}

	public static ShipmentDetailResponse of(Shipment s, ShipmentAssignment assignment) {
		return of(s, assignment, List.of(), List.of(), List.of(s),
				assignment != null && assignment.getAcceptedAt() != null ? 1 : 0);
	}

	public static ShipmentDetailResponse of(Shipment s, ShipmentAssignment assignment, List<ShipmentStop> stops,
			List<ShipmentCargoItem> cargoItems, List<Shipment> groupRequests, long confirmedVehicleCount) {
        return of(s,assignment,stops,cargoItems,groupRequests,confirmedVehicleCount,null);
    }
    public static ShipmentDetailResponse of(Shipment s, ShipmentAssignment assignment, List<ShipmentStop> stops,
            List<ShipmentCargoItem> cargoItems, List<Shipment> groupRequests, long confirmedVehicleCount,
            com.bootcamp.backend.vehicle.service.CompanyVehicleReservationService.Reserved providedVehicle) {
        return of(s,assignment,stops,cargoItems,groupRequests,confirmedVehicleCount,providedVehicle,null);
    }
    public static ShipmentDetailResponse of(Shipment s, ShipmentAssignment assignment, List<ShipmentStop> stops,
            List<ShipmentCargoItem> cargoItems,List<Shipment> groupRequests,long confirmedVehicleCount,
            com.bootcamp.backend.vehicle.service.CompanyVehicleReservationService.Reserved providedVehicle,
            com.bootcamp.backend.request.service.DeliveryEstimateStore.Estimate estimate) {
		return new ShipmentDetailResponse(ShipmentSummary.from(s),
				s.getPickupContactName(), s.getPickupContactPhone(),
				s.getDeliveryContactName(), s.getDeliveryContactPhone(),
				s.getLoadType(), s.getVehicleProvisionType(), s.isRequiresDriverLoading(), s.isVatIncluded(),
				s.getAgreedFare(), s.getDeliveryAt()!=null ? s.getDeliveryAt() : estimate==null ? null : estimate.automaticDeliveryAt(),
				assignment == null ? null : AssignmentInfo.from(assignment), s.getMaxOnboardWeightKg(),
				stops.stream().map(StopInfo::from).toList(), cargoItems.stream().map(CargoInfo::from).toList(),
				groupRequests.stream().map(ShipmentSummary::from).toList(), confirmedVehicleCount,
                s.getPickupZonecode(), s.getDeliveryZonecode(), s.getPickupLat(), s.getPickupLng(), s.getDeliveryLat(), s.getDeliveryLng(),providedVehicle,estimate,
                com.bootcamp.backend.settlement.dto.PaymentInfo.of(s));
	}
}
