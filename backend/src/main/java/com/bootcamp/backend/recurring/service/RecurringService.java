package com.bootcamp.backend.recurring.service;

import java.time.LocalDate;
import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.report.service.SanctionService;
import com.bootcamp.backend.common.policy.PolicyVersions;
import com.bootcamp.backend.recurring.dto.RecurringCreateRequest;
import com.bootcamp.backend.recurring.dto.RecurringResponse;
import com.bootcamp.backend.recurring.dto.RecurringUpdateRequest;
import com.bootcamp.backend.recurring.entity.RecurringShipment;
import com.bootcamp.backend.recurring.repository.RecurringShipmentRepository;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.repository.ShipmentRepository;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.entity.MemberStatus;
import com.bootcamp.backend.user.entity.UserStatus;
import com.bootcamp.backend.user.repository.CompanyMemberRepository;
import com.bootcamp.backend.user.repository.DriverRepository;
import com.bootcamp.backend.user.repository.UserRepository;

import lombok.RequiredArgsConstructor;

/**
 * P5-1 정기 배송 규칙 (수정_단순 5-2): 만들기 · 내 목록 · 수정 · 일시 중지 · 다시 시작 · 종료.
 * 규칙은 "앞으로 만들 회차"의 조건만 정함 — 이미 만든 회차 · 요청은 건드리지 않음 (자동 생성은 P5-2).
 * 정한 값(2차_내용 10번 · P5 메모): 기간 최대 366일, 대수 1~10, 시작일 = 오늘 이후.
 */
@Service
@Transactional
@RequiredArgsConstructor
public class RecurringService {

	static final int MAX_PERIOD_DAYS = 366;
	static final int MAX_VEHICLE_COUNT = 10;

	private final RecurringShipmentRepository recurringRepository;
	private final ShipmentRepository shipmentRepository;
	private final SanctionService sanctionService;
	private final DriverRepository driverRepository;
	private final UserRepository userRepository;
	private final ShipmentAssignmentRepository assignmentRepository;
	private final CompanyMemberRepository companyMemberRepository;

	@Transactional(readOnly = true)
	public List<RecurringResponse> list(Long userId) {
		return recurringRepository.findMine(userId).stream().map(RecurringResponse::from).toList();
	}

	public RecurringResponse create(Long userId, RecurringCreateRequest req) {
		Shipment template = shipmentRepository.findById(req.templateShipmentId())
				.orElseThrow(() -> BusinessException.notFound("요청을 찾을 수 없습니다."));
		if (!template.isOwnedBy(userId)) {
			throw BusinessException.forbidden("내 요청만 정기 배송으로 설정할 수 있습니다.");
		}
		if (!RecurringEligibility.isVerified(template)) {
			throw BusinessException.forbidden("인증을 완료해야 정기 배송을 만들 수 있습니다.");
		}
		// 일시 정지 중이면 새 정기 배송을 못 만듦 (3차 C1). 이미 있는 규칙은 아래 자동 생성이 건너뜀
		sanctionService.requireNotSuspended(userId, "새 정기 배송을 만들");
		if (!Boolean.TRUE.equals(req.excludedCargoConfirmed())) {
			throw BusinessException.badRequest("위험물 · 정밀 장비 · 해외 운송 화물이 아닌지 확인해 주세요.");
		}
		String days = RecurringDays.normalize(req.repeatDays());
		int count = vehicleCount(req.vehicleCount());
		checkPeriod(req.startDate(), req.endDate(), true);
		Driver preferred = preferredDriver(template, req.preferredDriverId());

		RecurringShipment rule = RecurringShipment.create(template, days, req.pickupTime(), req.startDate(),
				req.endDate(), count, preferred, userRepository.getReferenceById(userId), PolicyVersions.EXCLUDED_CARGO);
		return RecurringResponse.from(recurringRepository.save(rule));
	}

	/** 앞으로 만들 회차의 조건을 통째로 바꿈. 종료된 규칙은 못 바꿈 */
	public RecurringResponse update(Long userId, Long recurringId, RecurringUpdateRequest req) {
		RecurringShipment rule = myRule(userId, recurringId, "수정");
		if (rule.isEnded()) {
			throw BusinessException.conflict("종료된 정기 배송은 바꿀 수 없습니다.");
		}
		String days = RecurringDays.normalize(req.repeatDays());
		int count = vehicleCount(req.vehicleCount());
		// 시작일을 그대로 두면(이미 시작한 규칙) 과거여도 됨, 옮기는 날짜는 오늘 이후여야 함
		checkPeriod(req.startDate(), req.endDate(), !req.startDate().equals(rule.getStartDate()));
		Driver preferred = preferredDriver(rule.getTemplateShipment(), req.preferredDriverId());
		rule.changeSchedule(days, req.pickupTime(), req.startDate(), req.endDate(), count, preferred);
		return RecurringResponse.from(rule);
	}

	public RecurringResponse pause(Long userId, Long recurringId) {
		RecurringShipment rule = myRule(userId, recurringId, "일시 중지");
		if (!rule.isActive()) {
			throw BusinessException.conflict("운행 중인 정기 배송만 일시 중지할 수 있습니다.");
		}
		rule.pause();
		return RecurringResponse.from(rule);
	}

	public RecurringResponse resume(Long userId, Long recurringId) {
		RecurringShipment rule = myRule(userId, recurringId, "다시 시작");
		if (rule.isEnded() || rule.isActive()) {
			throw BusinessException.conflict("일시 중지한 정기 배송만 다시 시작할 수 있습니다.");
		}
		if (rule.getEndDate().isBefore(LocalDate.now())) {
			throw BusinessException.conflict("종료일이 지나 다시 시작할 수 없습니다. 기간을 고친 뒤 시작해 주세요.");
		}
		rule.resume();
		return RecurringResponse.from(rule);
	}

	public RecurringResponse end(Long userId, Long recurringId) {
		RecurringShipment rule = myRule(userId, recurringId, "종료");
		if (rule.isEnded()) {
			throw BusinessException.conflict("이미 종료된 정기 배송입니다.");
		}
		rule.end();
		return RecurringResponse.from(rule);
	}

	// ===== 내부 =====

	/** 잠그고 가져와서 내가 만든 규칙인지 확인 */
	private RecurringShipment myRule(Long userId, Long recurringId, String action) {
		RecurringShipment rule = recurringRepository.findByIdForUpdate(recurringId)
				.orElseThrow(() -> BusinessException.notFound("정기 배송을 찾을 수 없습니다."));
		if (!rule.isOwnedBy(userId)) {
			throw BusinessException.forbidden("내 정기 배송만 " + action + "할 수 있습니다.");
		}
		return rule;
	}

	private int vehicleCount(Integer requested) {
		int count = requested == null ? 1 : requested;
		if (count < 1 || count > MAX_VEHICLE_COUNT) {
			throw BusinessException.badRequest("차량 대수는 1대 이상 " + MAX_VEHICLE_COUNT + "대 이하로 입력해 주세요.");
		}
		return count;
	}

	/** 종료일 ≥ 시작일 (DB chk_recurring_period) · 종료일은 오늘 이후 · 기간 최대 366일. 시작일은 checkStart 일 때만 오늘 이후 */
	private void checkPeriod(LocalDate start, LocalDate end, boolean checkStart) {
		LocalDate today = LocalDate.now();
		if (checkStart && start.isBefore(today)) {
			throw BusinessException.badRequest("시작일은 오늘 이후여야 합니다.");
		}
		if (end.isBefore(start)) {
			throw BusinessException.badRequest("종료일은 시작일 이후여야 합니다.");
		}
		if (end.isBefore(today)) {
			throw BusinessException.badRequest("종료일은 오늘 이후여야 합니다.");
		}
		if (start.plusDays(MAX_PERIOD_DAYS).isBefore(end)) {
			throw BusinessException.badRequest("기간은 최대 " + MAX_PERIOD_DAYS + "일까지 정할 수 있습니다.");
		}
	}

	/**
	 * 우선 배정 기사: 없으면 null(바로 공개). 인증이 끝난 활동 중인 기사 중
	 * 원본 운송을 맡았던 기사(거절 · 취소 배차 제외)이거나 요청 회사의 소속(ACTIVE) 기사만 (REPORT 15).
	 * 아무 기사 번호나 넣어 이름을 알아내지 못하게, 안 되는 이유는 모두 같은 400
	 */
	private Driver preferredDriver(Shipment template, Long driverId) {
		if (driverId == null) {
			return null;
		}
		Driver driver = driverRepository.findById(driverId).orElse(null);
		if (driver == null || !driver.isApproved() || driver.getUser().getStatus() != UserStatus.ACTIVE
				|| !(drove(template, driver) || ourDriver(template, driver))) {
			throw BusinessException.badRequest("우선 배정할 수 있는 기사가 아닙니다.");
		}
		return driver;
	}

	private boolean drove(Shipment template, Driver driver) {
		return assignmentRepository.existsByShipment_ShipmentIdAndDriver_DriverIdAndStatusNotIn(template.getShipmentId(),
				driver.getDriverId(), ShipmentAssignment.CLOSED_WITHOUT_RUN);
	}

	private boolean ourDriver(Shipment template, Driver driver) {
		return template.getSenderCompany() != null && companyMemberRepository
				.findCompanyIds(driver.getUser().getUserId(), MemberStatus.ACTIVE)
				.contains(template.getSenderCompany().getCompanyId());
	}
}
