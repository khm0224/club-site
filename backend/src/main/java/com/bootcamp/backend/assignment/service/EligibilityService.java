package com.bootcamp.backend.assignment.service;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.VehicleUsageType;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;
import com.bootcamp.backend.assignment.service.EligibilityResult.Block;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.report.service.SanctionService;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.VehicleProvisionType;
import com.bootcamp.backend.user.entity.Company;
import com.bootcamp.backend.user.entity.CompanyStatus;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.vehicle.entity.OwnerType;
import com.bootcamp.backend.vehicle.entity.Vehicle;
import com.bootcamp.backend.vehicle.repository.VehicleRepository;

import lombok.RequiredArgsConstructor;

/**
 * P3-2 수락 조건 검사. 지원(P3-3) · 선정(P3-4) · 기사의 배차 수락(P3-5) · 정기 우선 제안(P5)이 모두 이 함수를 씁니다.
 * 검사 순서 (첫 실패가 사유):
 * 1. M1 상차 시각 ≤ 지금  2. 기사 인증 승인 (403)  2-1. 본인인증 유지 (403, 이름 · 연락처 변경으로 풀림)
 * 2-2. 일시 정지 중 아님 (403, 3차 C1 제재)
 * 3. 배차 가능 상태  4. M2 면허 유효기간 < 오늘
 * 5. M4 진행 중 배차(PENDING · ACCEPTED · DEPARTED · PICKED_UP) 3건 이상  6. M4 상차 시각 ±3시간 안에 내 진행 중 배차
 * 7. 차량: 내 차 + 배정된 회사 차 중 승인 · 운행 가능 · 톤수 · 차종 대체 · 리프트 · ±3시간 안에 그 차의 진행 중 배차 없음
 *    · 그 차로 운송할 사업체(회사 차 = 차 명의 회사, 내 차 = 내 사업체)가 ACTIVE (T3: 폐업 · 정지면 제외, 그 때문에 없으면 사업체 메시지)
 * 검사 중인 요청 자신에 걸린 배차(P3-5 의 내 PENDING 배차)는 건수 · 충돌에서 뺍니다.
 * 쓰기 경로는 호출하는 쪽이 요청 행 → 기사 행 순서로 잠근 뒤 assertEligible 을 부릅니다.
 */
@Service
@RequiredArgsConstructor
public class EligibilityService {

	static final Set<AssignmentStatus> ACTIVE = EnumSet.of(AssignmentStatus.PENDING, AssignmentStatus.ACCEPTED,
			AssignmentStatus.DEPARTED, AssignmentStatus.PICKED_UP);
	static final int MAX_ACTIVE = 3;
	static final Duration GAP = Duration.ofHours(3);

	static final String PICKUP_PASSED = "상차 시각이 지난 요청입니다.";
	static final String NOT_VERIFIED = "기사 인증을 완료해야 요청을 수락할 수 있습니다.";
	static final String NEEDS_REVERIFY = "이름이나 연락처가 바뀌어 본인인증을 다시 해야 요청을 수락할 수 있습니다.";
	static final String NOT_DRIVABLE = "배차 가능 상태를 켜야 수락할 수 있습니다.";
	static final String LICENSE_EXPIRED = "면허 유효기간이 지났습니다. 면허 정보를 갱신해 주세요.";
	static final String TOO_MANY = "진행 중인 운송이 " + MAX_ACTIVE + "건이라 더 수락할 수 없습니다.";
	static final String NO_VEHICLE = "요청 조건에 맞는 승인된 운행 가능 차량이 없습니다.";
	static final String CARRIER_INACTIVE = "운송 사업체가 폐업 · 정지 상태라 이 차로는 운송할 수 없습니다.";

	private final ShipmentAssignmentRepository assignmentRepository;
	private final VehicleRepository vehicleRepository;
	private final SanctionService sanctionService;
	private final Clock clock;
    private final com.bootcamp.backend.vehicle.service.CompanyVehicleReservationService vehicleReservations;

	/** 읽기 전용 (잠금 없음): 상세 화면의 항목별 값 + 첫 실패 사유 */
	public EligibilityResult evaluate(Driver driver, Shipment shipment, Long vehicleIdOrNull) {
        return evaluate(driver,shipment,vehicleIdOrNull,null);
    }

    public EligibilityResult evaluate(Driver driver, Shipment shipment, Long vehicleIdOrNull,
            VehicleUsageType usage) {
		LocalDateTime now = LocalDateTime.now(clock);
		LocalDate today = LocalDate.now(clock);
		LocalDateTime pickupAt = shipment.getPickupAt();

		boolean pickupPassed = !pickupAt.isAfter(now);
		// 인증 = 기사 승인 + 본인인증 유지. 승인 뒤 이름 · 연락처를 바꾸면 본인인증만 풀림(P1-7) → 다시 할 때까지 수락 불가
		boolean approved = driver.isApproved();
		boolean phoneVerified = driver.getUser().isPhoneVerified();
		// 일시 정지 중이면 새 일(지원 · 선정 · 배차 수락 · 정기 제안)을 막음 (3차 C1). 하던 운송은 이 검사를 안 거침
		Optional<SanctionService.ActiveSuspension> suspension = sanctionService.activeSuspension(driver.getUser().getUserId());
		boolean verified = approved && phoneVerified;
		boolean drivable = driver.isDrivable();
		LocalDate expiry = driver.getLicenseExpiryDate();
		boolean licenseValid = expiry != null && !expiry.isBefore(today);

		List<LocalDateTime> active = assignmentRepository.findActivePickupTimesOfDriver(driver.getDriverId(), ACTIVE,
				shipment.getShipmentId());
		Optional<LocalDateTime> conflict = active.stream().filter(t -> within(t, pickupAt)).findFirst(); // 이른 순 정렬
		VehiclePick pick = pickVehicle(driver, shipment, vehicleIdOrNull,usage);
		Optional<Vehicle> vehicle = pick.vehicle();

		Block block = null;
		if (pickupPassed) {
			block = new Block(HttpStatus.BAD_REQUEST, PICKUP_PASSED);
		} else if (!approved) {
			block = new Block(HttpStatus.FORBIDDEN, NOT_VERIFIED);
		} else if (!phoneVerified) {
			block = new Block(HttpStatus.FORBIDDEN, NEEDS_REVERIFY);
		} else if (suspension.isPresent()) {
			// 화주가 고르는 쪽에서도 보이는 문구라 사유는 빼고 끝나는 시각만
			block = new Block(HttpStatus.FORBIDDEN, SanctionService.publicMessage("새 요청을 수락할", suspension.get()));
		} else if (!drivable) {
			block = new Block(HttpStatus.BAD_REQUEST, NOT_DRIVABLE);
		} else if (!licenseValid) {
			block = new Block(HttpStatus.BAD_REQUEST, LICENSE_EXPIRED);
		} else if (active.size() >= MAX_ACTIVE) {
			block = new Block(HttpStatus.BAD_REQUEST, TOO_MANY);
		} else if (conflict.isPresent()) {
			block = new Block(HttpStatus.BAD_REQUEST, conflictMessage(conflict.get()));
		} else if (vehicle.isEmpty()) {
			block = new Block(HttpStatus.BAD_REQUEST, pick.carrierInactive() ? CARRIER_INACTIVE : NO_VEHICLE);
		}
		return new EligibilityResult(pickupPassed, verified, drivable, licenseValid, conflict.isPresent(), vehicle,
				block);
	}

	/** 쓰기 경로: 요청 · 기사 행을 잠근 뒤 호출. 첫 실패를 BusinessException 으로, 통과면 쓸 차량을 돌려줌 */
	public Vehicle assertEligible(Driver lockedDriver, Shipment lockedShipment, Long vehicleIdOrNull) {
        return assertEligible(lockedDriver,lockedShipment,vehicleIdOrNull,null);
    }
    public Vehicle assertEligible(Driver lockedDriver, Shipment lockedShipment, Long vehicleIdOrNull,
            VehicleUsageType usage) {
		EligibilityResult r = evaluate(lockedDriver, lockedShipment, vehicleIdOrNull,usage);
		if (r.block() != null) {
			throw new BusinessException(r.block().status(), r.block().message());
		}
		return r.vehicle().orElseThrow();
	}

	/** 고른 차 + 비어 있으면 "운송 사업체가 폐업 · 정지라서" 인지 (그 차들만 아니면 쓸 수 있는 차가 있었음) */
	private record VehiclePick(Optional<Vehicle> vehicle, boolean carrierInactive) {
	}

	/**
	 * 차량 검사를 모두 통과한 첫 차 (지정하면 그 차만 후보).
	 * 마지막 검사: 그 차로 운송할 사업체(AssignmentCreator 와 같은 규칙)가 ACTIVE 여야 함 (폐업 · 정지면 제외)
	 */
	private VehiclePick pickVehicle(Driver driver, Shipment shipment, Long vehicleIdOrNull,
            VehicleUsageType usage) {
        var reserved=vehicleReservations.forShipment(shipment.getShipmentId());
        var policy=shipment.getVehicleProvisionType();
        var companyPolicy=policy==VehicleProvisionType.COMPANY_PROVIDED;
        var optional=policy==VehicleProvisionType.OPTIONAL;
        if ((companyPolicy && usage==VehicleUsageType.DRIVER_PROVIDED)
            || (policy==VehicleProvisionType.DRIVER_PROVIDED && usage==VehicleUsageType.COMPANY_PROVIDED))
            return new VehiclePick(Optional.empty(),false);
        List<Vehicle> own=vehicleRepository.findUsableByUserId(driver.getUser().getUserId());
        List<Vehicle> provided=reserved.isPresent() ? vehicleRepository.findById(reserved.get().vehicleId()).stream().toList()
            : shipment.getSenderCompany()!=null && (companyPolicy || optional)
                ? vehicleRepository.findByOwnerCompany_CompanyIdOrderByVehicleIdDesc(shipment.getSenderCompany().getCompanyId()) : List.of();
        List<Vehicle> pool;
        if(usage==VehicleUsageType.DRIVER_PROVIDED) pool=optional
            ? own.stream().filter(v -> v.getOwnerType()==OwnerType.USER || shipment.getSenderCompany()==null
                || !v.getOwnerCompany().getCompanyId().equals(shipment.getSenderCompany().getCompanyId())).toList() : own;
        else if(companyPolicy || usage==VehicleUsageType.COMPANY_PROVIDED) pool=provided;
        else if(optional) pool=java.util.stream.Stream.concat(provided.stream(),own.stream()).distinct().toList();
        else pool=reserved.isPresent() ? provided : own;
		List<Vehicle> candidates = pool.stream()
				.filter(v -> vehicleIdOrNull == null || v.getVehicleId().equals(vehicleIdOrNull))
				.filter(Vehicle::isApproved)
				.filter(v -> v.canCarry(shipment.getRequiredVehicleType(), shipment.getRequiredTonnage(),
						shipment.isRequiresLift(), shipment.getCargoTemperature()))
                .filter(v -> !vehicleReservations.isReservedElsewhere(shipment,v.getVehicleId()))
				.toList();
		if (candidates.isEmpty()) {
			return new VehiclePick(Optional.empty(), false);
		}
		LocalDateTime pickupAt = shipment.getPickupAt();
		Set<Long> booked = new HashSet<>(assignmentRepository.findVehicleIdsBookedBetween(
				candidates.stream().map(Vehicle::getVehicleId).toList(), ACTIVE, shipment.getShipmentId(),
				pickupAt.minus(GAP), pickupAt.plus(GAP)));
		List<Vehicle> free = candidates.stream().filter(v -> !booked.contains(v.getVehicleId())).toList();
		Optional<Vehicle> usable = free.stream().filter(v -> carrierActive(driver, v)).findFirst();
		return new VehiclePick(usable, usable.isEmpty() && !free.isEmpty());
	}

	/**
	 * 운송 수행 사업체: 회사 명의 차 = 그 회사, 본인 차 = 기사 본인 사업체 (AssignmentCreator 와 같음).
	 * 본인 사업체가 없는 개인 기사의 본인 차는 따질 회사가 없으므로 통과
	 */
	private static boolean carrierActive(Driver driver, Vehicle v) {
		Company carrier = v.getOwnerType() == OwnerType.COMPANY ? v.getOwnerCompany()
				: driver.getIndependentBusinessCompany();
		return carrier == null || carrier.getStatus() == CompanyStatus.ACTIVE;
	}

	private static boolean within(LocalDateTime other, LocalDateTime pickupAt) {
		return Duration.between(other, pickupAt).abs().compareTo(GAP) <= 0;
	}

	/** "11월 12일 9시 운송과 시간이 겹칩니다." / 분이 있으면 "9시 30분" */
	static String conflictMessage(LocalDateTime t) {
		String time = t.getHour() + "시" + (t.getMinute() != 0 ? " " + t.getMinute() + "분" : "");
		return t.getMonthValue() + "월 " + t.getDayOfMonth() + "일 " + time + " 운송과 시간이 겹칩니다.";
	}
}
