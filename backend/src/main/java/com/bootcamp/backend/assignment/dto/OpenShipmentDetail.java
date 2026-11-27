package com.bootcamp.backend.assignment.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import com.bootcamp.backend.request.entity.ShipmentStop;
import com.bootcamp.backend.request.entity.ShipmentCargoItem;
import com.bootcamp.backend.request.entity.StopType;
import com.bootcamp.backend.request.entity.LoadType;
import com.bootcamp.backend.request.dto.ShipmentDetailResponse.CargoInfo;
import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentApplication;
import com.bootcamp.backend.assignment.entity.ShipmentApplicationStatus;
import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.assignment.entity.VehicleUsageType;
import com.bootcamp.backend.vehicle.entity.VehicleType;
import com.bootcamp.backend.request.dto.ShipmentSummary;
import com.bootcamp.backend.request.entity.Shipment;
import com.fasterxml.jackson.annotation.JsonUnwrapped;

/**
 * 기사용 공개 요청 상세. 상 · 하차지 담당자 연락처는 배차 후(내 운송)에만 보여줍니다.
 * eligibility 는 "지금 내가 수락할 수 있는지" 화면에 미리 보여주기 위한 값입니다 (P3-2 EligibilityService.evaluate).
 * myApplication = 이 요청(묶음이면 같은 묶음 어느 행이든)에 대한 내 진행 중(PENDING · SELECTED) 지원서, 없으면 null (P3-3).
 */
public record OpenShipmentDetail(
		@JsonUnwrapped ShipmentSummary shipment,
		Eligibility eligibility,
		MyApplication myApplication,
        List<PublicStop> stops, List<CargoInfo> cargoItems, BigDecimal maxOnboardWeightKg,
        LoadType loadType, long groupTotal, long confirmedVehicleCount, long groupRemaining,
        com.bootcamp.backend.request.entity.VehicleProvisionType vehicleProvisionType,
        com.bootcamp.backend.vehicle.service.CompanyVehicleReservationService.Reserved providedVehicle,
        List<VehicleOption> vehicleOptions) {

    /** Each permitted usage has its own server-checked vehicle and eligibility. */
    public record VehicleOption(VehicleUsageType vehicleUsageType, Long vehicleId, String plateNumber,
            VehicleType vehicleType, BigDecimal tonnage, Eligibility eligibility) {}

    /** 공개 경로에는 담당자 이름·전화번호를 포함하지 않습니다. */
    public record PublicStop(Long stopId, int seq, StopType stopType, String address,
            String detailAddress, LocalDateTime scheduledAt) {
        static PublicStop from(ShipmentStop stop) {
            return new PublicStop(stop.getStopId(), stop.getSeq(), stop.getStopType(),
                    stop.getAddress(), stop.getDetailAddress(), stop.getScheduledAt());
        }
    }

    public static OpenShipmentDetail withPlan(Shipment s, Eligibility eligibility,
            ShipmentApplication application, ShipmentAssignment assignment, List<ShipmentStop> stops,
            List<ShipmentCargoItem> items, long total, long confirmed, long remaining) {
        return withPlan(s,eligibility,application,assignment,stops,items,total,confirmed,remaining,null);
    }
    public static OpenShipmentDetail withPlan(Shipment s, Eligibility eligibility,
            ShipmentApplication application, ShipmentAssignment assignment, List<ShipmentStop> stops,
            List<ShipmentCargoItem> items, long total, long confirmed, long remaining,
            com.bootcamp.backend.vehicle.service.CompanyVehicleReservationService.Reserved providedVehicle) {
        return withPlan(s, eligibility, application, assignment, stops, items, total, confirmed, remaining,
                providedVehicle, List.of());
    }
    public static OpenShipmentDetail withPlan(Shipment s, Eligibility eligibility,
            ShipmentApplication application, ShipmentAssignment assignment, List<ShipmentStop> stops,
            List<ShipmentCargoItem> items, long total, long confirmed, long remaining,
            com.bootcamp.backend.vehicle.service.CompanyVehicleReservationService.Reserved providedVehicle,
            List<VehicleOption> vehicleOptions) {
        return new OpenShipmentDetail(ShipmentSummary.from(s).forDriver(), eligibility, MyApplication.from(application, assignment),
                stops.stream().map(PublicStop::from).toList(), items.stream().map(CargoInfo::from).toList(),
                s.getMaxOnboardWeightKg(), s.getLoadType(), total, confirmed, remaining,s.getVehicleProvisionType(),providedVehicle,
                vehicleOptions);
    }

	/**
	 * verified = 기사 인증 승인, drivable = 배차 가능 상태 켜짐,
	 * hasSuitableVehicle = 승인 · 운행 가능 · 톤수 · 차종 대체 · 리프트 · 차량 이중 배차(±3시간) 검사를 통과한 차 있음 (suitablePlateNumber = 그 차).
	 * licenseValid = 면허 유효기간 ≥ 오늘 (M2), scheduleConflict = 내 진행 중 배차와 상차 시각 ±3시간 (M4),
	 * pickupPassed = 상차 시각이 지남 (M1).
	 * blockedReason = 검사 순서상 첫 실패 메시지 (진행 중 3건 초과도 여기로만 알림), 통과면 null.
	 *   공개 요청에 내 진행 중 지원서가 있으면 "이미 지원한 요청입니다." 가 우선.
	 * canApply = 공개 상태(REQUESTED) + 모든 검사 통과 + 내 진행 중 지원서가 없음 (P3-3 지원).
	 *   (1차 바로 수락 칸 canAccept 는 P3-6a 에서 뺌, 화면은 canApply 만 씀)
	 */
	public record Eligibility(boolean verified, boolean drivable, boolean hasSuitableVehicle,
			String suitablePlateNumber, boolean licenseValid, boolean scheduleConflict,
			boolean pickupPassed, String blockedReason, boolean canApply) {
	}

	/**
	 * shipmentAssignmentId · assignmentStatus = 지원서가 SELECTED 일 때 그 지원서로 만든 배차 (P3-5: PENDING 이면 수락 · 거절),
	 * 그 밖에는 null. acceptDeadline = 그 배차가 PENDING 일 때 응답 기한 (10번 #16), 아니면 null
	 */
	public record MyApplication(Long shipmentApplicationId, ShipmentApplicationStatus status, String statusLabel,
			Long shipmentAssignmentId, AssignmentStatus assignmentStatus, LocalDateTime acceptDeadline,
            VehicleUsageType vehicleUsageType, Long vehicleId, String plateNumber) {

		public static MyApplication from(ShipmentApplication a, ShipmentAssignment assignmentOrNull) {
			if (a == null) {
				return null;
			}
			ShipmentAssignment asg = a.getStatus() == ShipmentApplicationStatus.SELECTED ? assignmentOrNull : null;
			return new MyApplication(a.getShipmentApplicationId(), a.getStatus(), a.getStatus().getLabel(),
					asg == null ? null : asg.getShipmentAssignmentId(), asg == null ? null : asg.getStatus(), asg == null ? null : asg.acceptDeadline(),
                    a.getVehicleUsageType(), a.getVehicle() == null ? null : a.getVehicle().getVehicleId(),
                    a.getVehicle() == null ? null : a.getVehicle().getPlateNumber());
		}
	}

	/** myAssignmentOrNull = myActiveOrNull 이 SELECTED 일 때 그 지원서의 배차 (REJECTED · CANCELLED 제외) */
	public static OpenShipmentDetail of(Shipment s, Eligibility eligibility, ShipmentApplication myActiveOrNull,
			ShipmentAssignment myAssignmentOrNull) {
		return withPlan(s, eligibility, myActiveOrNull, myAssignmentOrNull, List.of(), List.of(), 1, 0, 1);
	}
}
