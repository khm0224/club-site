package com.bootcamp.backend.vehicle.service;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.user.entity.Company;
import com.bootcamp.backend.user.entity.CompanyMember;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.entity.MemberStatus;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.repository.CompanyMemberRepository;
import com.bootcamp.backend.user.repository.DriverRepository;
import com.bootcamp.backend.vehicle.dto.VehicleCreateRequest;
import com.bootcamp.backend.vehicle.dto.VehicleDetailsRequest;
import com.bootcamp.backend.vehicle.dto.VehicleResponse;
import com.bootcamp.backend.vehicle.entity.OwnerType;
import com.bootcamp.backend.vehicle.entity.Vehicle;
import com.bootcamp.backend.vehicle.entity.VehicleAssignment;
import com.bootcamp.backend.vehicle.entity.VehicleStatus;
import com.bootcamp.backend.vehicle.entity.VehicleType;
import com.bootcamp.backend.vehicle.repository.VehicleAssignmentRepository;
import com.bootcamp.backend.vehicle.repository.VehicleRepository;
import com.bootcamp.backend.verification.rule.VehicleOwnershipRule;
import com.bootcamp.backend.verification.rule.VehicleOwnershipRule.Decision;
import com.bootcamp.backend.verification.rule.VehicleOwnershipRule.DriverProfile;
import com.bootcamp.backend.verification.verifier.Formats;
import com.bootcamp.backend.verification.verifier.VehicleVerifier;
import com.bootcamp.backend.verification.verifier.VehicleVerifier.VehicleCheck;

import lombok.RequiredArgsConstructor;

/** 로드맵 7단계. 등록 · 재검증 모두 "기관 확인(3번) → 명의 규칙(4번) → 저장(5번)" 순서 */
@Service
@Transactional
@RequiredArgsConstructor
public class VehicleServiceImpl implements VehicleService {

	private static final String SPEC_MISMATCH = "차종 또는 톤수가 등록 정보와 다릅니다.";

	private final VehicleRepository vehicleRepository;
	private final VehicleAssignmentRepository vehicleAssignmentRepository;
	private final DriverRepository driverRepository;
	private final CompanyMemberRepository companyMemberRepository;
	private final ShipmentAssignmentRepository assignmentRepository;
	private final VehicleVerifier vehicleVerifier;

	@Override
	@Transactional(readOnly = true)
	public List<VehicleResponse> getMyVehicles(Long userId) {
		return vehicleRepository.findUsableByUserId(userId).stream()
				.map(VehicleResponse::from)
				.toList();
	}

	@Override
	public VehicleResponse register(Long userId, VehicleCreateRequest req) {
		// 1. 승인된 기사만
		Driver driver = approvedDriver(userId, "기사 인증을 완료해야 차량을 등록할 수 있습니다.");
		String plate = Formats.normalizePlate(req.getPlateNumber());

		// 2. 같은 번호 차 (잠금). 승인된 차면 409, 미승인 차면 검증 통과 시 인수
		Vehicle existing = vehicleRepository.findByPlateNumberForUpdate(plate).orElse(null);
		if (existing != null) {
			if (existing.isApproved()) {
				throw BusinessException.conflict("이미 등록된 차량 번호입니다.");
			}
			if (assignmentRepository.existsByVehicle_VehicleIdAndStatusIn(existing.getVehicleId(),
					ShipmentAssignment.IN_PROGRESS)) {
				throw BusinessException.conflict("운행 중인 차량이라 지금은 등록할 수 없습니다.");
			}
		}

		// 3. 기관 확인 (존재 · 영업용 · 차종/톤수)  4. 명의 규칙
		Placement placement = decide(driver, plate, req.getVehicleType(), req.getTonnage(), false);

		// 5. 저장: 새 차 또는 인수 (기존 행을 고침)
		Vehicle vehicle;
		if (existing == null) {
			vehicle = placement.decision().ownerType() == OwnerType.USER
					? Vehicle.ofDriver(driver.getUser(), plate, req.getVehicleType(), req.getTonnage())
					: Vehicle.ofCompany(placement.company(), plate, req.getVehicleType(), req.getTonnage());
			vehicle.changeDetails(Boolean.TRUE.equals(req.getHasLift()), req.getCargoLengthCm(), req.getCargoWidthCm(),
					req.getCargoHeightCm());
			vehicle.approve();
			vehicleRepository.save(vehicle);
		} else {
			vehicle = existing;
			vehicle.changeSpec(req.getVehicleType(), req.getTonnage());
			vehicle.changeDetails(Boolean.TRUE.equals(req.getHasLift()), req.getCargoLengthCm(), req.getCargoWidthCm(),
					req.getCargoHeightCm());
			applyOwner(vehicle, driver, placement);
		}
		assignIfCompanyCar(vehicle, driver, placement);
		return VehicleResponse.from(vehicle);
	}

	@Override
	public VehicleResponse verify(Long userId, Long vehicleId) {
		Driver driver = approvedDriver(userId, "기사 인증을 완료해야 차량을 등록할 수 있습니다.");
		Vehicle vehicle = vehicleRepository.findByIdForUpdate(vehicleId)
				.orElseThrow(() -> BusinessException.notFound("차량을 찾을 수 없습니다."));
		if (!isMine(vehicle, userId)) {
			throw BusinessException.forbidden("내 차량만 검증할 수 있습니다.");
		}
		if (vehicle.isApproved()) {
			throw BusinessException.conflict("이미 승인된 차량입니다.");
		}
		// 재검증은 입력이 없으므로 저장된 차종 · 톤수로 확인
		Placement placement = decide(driver, vehicle.getPlateNumber(), vehicle.getVehicleType(), vehicle.getTonnage(),
				true);
		applyOwner(vehicle, driver, placement);
		assignIfCompanyCar(vehicle, driver, placement);
		return VehicleResponse.from(vehicle);
	}

	@Override
	public void changeStatus(Long userId, Long vehicleId, VehicleStatus status) {
		Vehicle vehicle = vehicleRepository.findById(vehicleId)
				.orElseThrow(() -> BusinessException.notFound("차량을 찾을 수 없습니다."));
		if (!isMine(vehicle, userId)) {
			throw BusinessException.forbidden("내 차량만 변경할 수 있습니다.");
		}
		vehicle.changeStatus(status);
	}

	/** P3-7: 리프트 · 적재함 크기 수정. 승인 여부 · 상태와 상관없이 내 차(명의 또는 배정)면 가능 */
	@Override
	public VehicleResponse changeDetails(Long userId, Long vehicleId, VehicleDetailsRequest req) {
		Vehicle vehicle = vehicleRepository.findByIdForUpdate(vehicleId)
				.orElseThrow(() -> BusinessException.notFound("차량을 찾을 수 없습니다."));
		if (!isMine(vehicle, userId)) {
			throw BusinessException.forbidden("내 차량만 수정할 수 있습니다.");
		}
		vehicle.changeDetails(Boolean.TRUE.equals(req.getHasLift()), req.getCargoLengthCm(), req.getCargoWidthCm(),
				req.getCargoHeightCm());
		return VehicleResponse.from(vehicle);
	}

	// ===== 내부 =====

	/** 명의 규칙 결과 + 운송사 명의면 그 회사 행 · 내 소속 */
	private record Placement(Decision decision, Company company, CompanyMember membership) {
	}

	/** 3번(기관 확인) + 4번(명의 규칙). 실패하면 400 + 사유, 아무것도 바꾸지 않음 */
	private Placement decide(Driver driver, String plate, VehicleType type, BigDecimal tonnage, boolean reverify) {
		VehicleCheck check = vehicleVerifier.verify(plate, type, tonnage);
		if (!check.result().passed()) {
			String message = check.result().message();
			if (reverify && SPEC_MISMATCH.equals(message)) {
				message += " 올바른 차종 · 톤수로 다시 등록해 주세요.";
			}
			throw BusinessException.badRequest(message);
		}

		List<CompanyMember> memberships = companyMemberRepository
				.findByUser_UserIdAndStatus(driver.getUser().getUserId(), MemberStatus.ACTIVE).stream()
				.filter(m -> m.getAffiliationType() != null)
				.toList();
		Map<String, CompanyMember> byBusinessNumber = memberships.stream()
				.collect(Collectors.toMap(m -> m.getCompany().getBusinessNumber(), m -> m, (a, b) -> a));
		DriverProfile profile = new DriverProfile(driver.getUser().getName(), driver.isOperatesIndependently(),
				byBusinessNumber.entrySet().stream()
						.collect(Collectors.toMap(Map.Entry::getKey, e -> e.getValue().getAffiliationType())));

		Decision decision = VehicleOwnershipRule.decide(check.registered(), profile);
		if (!decision.allowed()) {
			throw BusinessException.badRequest(decision.failMessage());
		}
		if (decision.ownerType() == OwnerType.USER) {
			return new Placement(decision, null, null);
		}
		CompanyMember membership = byBusinessNumber.get(decision.companyBusinessNumber());
		return new Placement(decision, membership.getCompany(), membership);
	}

	/** 인수 · 재검증: owner_type 과 소유자 칸을 같이 바꾸고 승인 */
	private void applyOwner(Vehicle vehicle, Driver driver, Placement placement) {
		if (placement.decision().ownerType() == OwnerType.USER) {
			vehicle.changeOwnerToUser(driver.getUser());
		} else {
			vehicle.changeOwnerToCompany(placement.company());
		}
		vehicle.approve();
	}

	/**
	 * 회사 명의 차면 나에게 배정 (이미 나에게 같은 소속으로 배정돼 있으면 그대로).
	 * 다른 배정이 있으면 end() → flush() → 새 배정: flush 없이 저장하면 IDENTITY INSERT 가 UPDATE 보다 먼저 실행되어
	 * ux_vehicle_one_active_assignment 에 걸림 (7단계 5번)
	 */
	private void assignIfCompanyCar(Vehicle vehicle, Driver driver, Placement placement) {
		VehicleAssignment current = vehicleAssignmentRepository
				.findByVehicle_VehicleIdAndEndedAtIsNull(vehicle.getVehicleId()).orElse(null);
		boolean companyCar = placement.decision().ownerType() == OwnerType.COMPANY;
		if (current != null) {
			boolean sameAsNeeded = companyCar && current.getDriver().getDriverId().equals(driver.getDriverId())
					&& current.getCompanyMember() != null
					&& current.getCompanyMember().getCompanyMemberId().equals(placement.membership().getCompanyMemberId());
			if (sameAsNeeded) {
				return;
			}
			current.end();
			vehicleAssignmentRepository.flush();
		}
		if (companyCar) {
			vehicleAssignmentRepository.save(VehicleAssignment.assign(vehicle, driver, placement.membership()));
		}
	}

	private Driver approvedDriver(Long userId, String message) {
		Driver driver = driverRepository.findByUser_UserId(userId)
				.orElseThrow(() -> BusinessException.forbidden("기사 회원만 이용할 수 있습니다."));
		if (!driver.isApproved()) {
			throw BusinessException.forbidden(message);
		}
		return driver;
	}

	/** 내 명의 차이거나 나에게 현재 배정된 차 */
	private boolean isMine(Vehicle vehicle, Long userId) {
		User owner = vehicle.getOwnerUser();
		if (owner != null && owner.getUserId().equals(userId)) {
			return true;
		}
		return vehicleAssignmentRepository.existsByVehicle_VehicleIdAndDriver_User_UserIdAndEndedAtIsNull(
				vehicle.getVehicleId(), userId);
	}
}
