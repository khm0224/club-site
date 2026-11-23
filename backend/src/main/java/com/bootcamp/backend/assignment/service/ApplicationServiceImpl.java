package com.bootcamp.backend.assignment.service;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.dto.ApplicationResponse;
import com.bootcamp.backend.assignment.dto.ApplyRequest;
import com.bootcamp.backend.assignment.dto.MyApplicationItem;
import com.bootcamp.backend.assignment.entity.ShipmentApplication;
import com.bootcamp.backend.assignment.entity.ShipmentApplicationStatus;
import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.assignment.entity.VehicleUsageType;
import com.bootcamp.backend.assignment.repository.ShipmentApplicationRepository;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.notification.entity.NotificationType;
import com.bootcamp.backend.notification.service.NotificationService;
import com.bootcamp.backend.recurring.service.RecurringOfferService;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.VehicleProvisionType;
import com.bootcamp.backend.request.repository.ShipmentRepository;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.repository.DriverRepository;
import com.bootcamp.backend.vehicle.entity.Vehicle;
import com.bootcamp.backend.vehicle.entity.OwnerType;
import com.bootcamp.backend.report.service.SanctionService;
import com.bootcamp.backend.user.service.UserBlockService;

import lombok.RequiredArgsConstructor;

/**
 * P3-3 기사 지원 · 철회 · 내 지원 목록.
 * 지원 트랜잭션의 잠금 순서는 늘 요청 행(FOR SHARE) → 기사 행(FOR UPDATE). P3-4 선정 · P3-5 배차 수락과 같은 방향.
 */
@Service
@Transactional
@RequiredArgsConstructor
public class ApplicationServiceImpl implements ApplicationService {

	static final String DUPLICATE = "이미 지원한 요청입니다.";
	private static final String NOT_FOUND = "요청을 찾을 수 없습니다.";
	private static final String APPLICATION_NOT_FOUND = "지원서를 찾을 수 없습니다.";
	private static final String NOT_PENDING = "검토 중인 지원서만 철회할 수 있습니다.";
	private static final String TOO_MANY = "이 요청에는 더 지원할 수 없습니다.";
	private static final String MESSAGE_TOO_LONG = "전달할 내용은 500자까지 쓸 수 있습니다.";
	private static final String DRIVER_ONLY = "기사 회원만 이용할 수 있습니다.";
	private static final String ONE_ACTIVE_INDEX = "ux_application_one_active";
	private static final int MESSAGE_MAX = 500;
	/** 같은 요청 행 · 같은 기사 지원 횟수 (철회 · 거절 · 취소 포함 누적, 10번 결정 #4) */
	private static final int MAX_APPLICATIONS = 10;

	private final ShipmentRepository shipmentRepository;
	private final ShipmentApplicationRepository applicationRepository;
	private final ShipmentAssignmentRepository assignmentRepository;
	private final DriverRepository driverRepository;
	private final EligibilityService eligibilityService;
	private final NotificationService notificationService;
	private final UserBlockService userBlockService;
	private final SanctionService sanctionService;
	private final RecurringOfferService recurringOfferService;
	private final Clock clock;

	/**
	 * 0. 전달할 말 다듬기 (잠그기 전): 앞뒤 공백 제거, 비면 null, 500자 넘으면 400
	 * 1. 대상 행: 묶음이면 남은 행 중 번호가 가장 작은 것 (P3-1 목록과 같은 규칙). 그 행을 FOR SHARE 로 잠금
	 * 2. 잠근 뒤 다시 공개 조건 (REQUESTED + 상차 전) → 아니면 404 (M5 상세와 같은 말)
	 * 2-1. P5-4 이 행에 정기 우선 제안이 걸려 있으면 409 (묶음은 1번에서 제안 없는 행을 먼저 고름)
	 * 3. 기사 행 잠금 (요청 → 기사 순서)
	 * 4. P3-2 수락 조건 (첫 실패 메시지)
	 * 5. 이 요청(묶음이면 묶음 전체)에 내 진행 중 지원서 → 409
	 * 6. 이 행에 낸 지원서가 10건 이상 → 400
	 * 7. 새 행 INSERT (DB 의 ux_application_one_active 위반도 같은 409)
	 * 8. 화주 알림 APPLICATION_RECEIVED (같은 트랜잭션)
	 */
	@Override
	public ApplicationResponse apply(Long userId, Long shipmentId, ApplyRequest request) {
		String message = cleanMessage(request.message());
		LocalDateTime now = LocalDateTime.now(clock);

		Shipment shipment = lockTarget(shipmentId, now)
				.filter(s -> s.isOpenAt(now))
				// P6 차단 (B5): 화주와 차단 관계면 여기서도 404 (AcceptServiceImpl.hiddenByBlock 과 같은 판단)
				.filter(s -> !userBlockService.isBlockedBetween(userId, s.getSenderUser().getUserId()))
				// 3차 C1: 화주가 일시 정지 중이면 공고가 숨겨지므로 지원도 404 (AcceptServiceImpl.hiddenBySuspension 과 같은 판단)
				.filter(s -> sanctionService.activeSuspension(s.getSenderUser().getUserId()).isEmpty())
				.orElseThrow(() -> BusinessException.notFound(NOT_FOUND));
		// P5-4: 이 행에 정기 우선 제안이 걸려 있으면 409 (다른 기사 · 우선 기사 모두, 기사 잠금 전 · 읽기만)
		String offerReason = recurringOfferService.driverBlockReason(shipment, userId);
		if (offerReason != null) {
			throw BusinessException.conflict(offerReason);
		}

		Driver driver = driverRepository.findByUserIdForUpdateTimeout(userId)
				.orElseThrow(() -> BusinessException.forbidden(DRIVER_ONLY));
		var usage = request.vehicleUsageType();
		var policy = shipment.getVehicleProvisionType();
		if ((policy == VehicleProvisionType.DRIVER_PROVIDED && usage == VehicleUsageType.COMPANY_PROVIDED)
				|| (policy == VehicleProvisionType.COMPANY_PROVIDED && usage == VehicleUsageType.DRIVER_PROVIDED)) {
			throw BusinessException.badRequest("화주가 허용한 차량 이용 방식을 선택해 주세요.");
		}
		Vehicle checked = eligibilityService.assertEligible(driver, shipment, request.vehicleId(), usage);
		if (usage == null && policy != null) {
			boolean provided = policy != VehicleProvisionType.DRIVER_PROVIDED
					&& checked.getOwnerType() == OwnerType.COMPANY && shipment.getSenderCompany() != null
					&& checked.getOwnerCompany().getCompanyId().equals(shipment.getSenderCompany().getCompanyId());
			usage = provided ? VehicleUsageType.COMPANY_PROVIDED : VehicleUsageType.DRIVER_PROVIDED;
		}

		if (applicationRepository.findMyActive(driver.getDriverId(), shipment,
                shipmentRepository.hasDistinctPlans(shipment.getGroupId())).isPresent()) {
			throw BusinessException.conflict(DUPLICATE);
		}
		if (applicationRepository.countByShipment_ShipmentIdAndDriver_DriverId(shipment.getShipmentId(),
				driver.getDriverId()) >= MAX_APPLICATIONS) {
			throw BusinessException.badRequest(TOO_MANY);
		}

		// 선택 방식과 검사 차량을 함께 저장. 정책과 차량 지정이 모두 없는 이전 요청만 NULL 유지.
		Vehicle vehicle = request.vehicleId() == null && usage == null ? null : checked;
		var draft = ShipmentApplication.apply(shipment, driver, vehicle, message, now);
		draft.chooseVehicleUsage(usage);
		ShipmentApplication application = insert(draft);

		notificationService.send(shipment.getSenderUser().getUserId(), NotificationType.APPLICATION_RECEIVED,
				"새 지원이 도착했습니다",
				driver.getUser().getName() + " 기사님이 [" + displayTitle(shipment) + "]에 지원했습니다.",
				shipment.getShipmentId());
		return ApplicationResponse.from(application);
	}

	/** 내 지원서만 (남의 것 · 없는 번호 = 404). 잠근 뒤 PENDING 인지 확인 → 아니면 409 */
	@Override
	public ApplicationResponse withdraw(Long userId, Long shipmentApplicationId) {
		ShipmentApplication application = applicationRepository.findMineForUpdate(shipmentApplicationId, userId)
				.orElseThrow(() -> BusinessException.notFound(APPLICATION_NOT_FOUND));
		if (application.getStatus() != ShipmentApplicationStatus.PENDING) {
			throw BusinessException.conflict(NOT_PENDING);
		}
		application.withdraw(LocalDateTime.now(clock));
		return ApplicationResponse.from(application);
	}

	@Override
	@Transactional(readOnly = true)
	public PageResponse<MyApplicationItem> getMine(Long userId, ShipmentApplicationStatus status, int page, int size) {
		Driver driver = driverRepository.findByUser_UserId(userId)
				.orElseThrow(() -> BusinessException.forbidden(DRIVER_ONLY));
		var pageable = PageRequest.of(Math.max(page, 1) - 1, Math.clamp(size, 1, 50),
				Sort.by(Sort.Order.desc("appliedAt"), Sort.Order.desc("shipmentApplicationId")));
		var result = status == null ? applicationRepository.findByDriver_DriverId(driver.getDriverId(), pageable)
				: applicationRepository.findByDriver_DriverIdAndStatus(driver.getDriverId(), status, pageable);

		// P3-5: SELECTED 지원서의 배차 번호 · 상태 (이 쪽의 지원서들을 쿼리 1번으로)
		List<Long> selectedIds = result.getContent().stream()
				.filter(a -> a.getStatus() == ShipmentApplicationStatus.SELECTED)
				.map(ShipmentApplication::getShipmentApplicationId).toList();
		Map<Long, ShipmentAssignment> byApplication = selectedIds.isEmpty() ? Map.of()
				: assignmentRepository
						.findByShipmentApplication_ShipmentApplicationIdInAndStatusNotIn(selectedIds,
								ShipmentAssignment.CLOSED_WITHOUT_RUN)
						.stream().collect(Collectors.toMap(a -> a.getShipmentApplication().getShipmentApplicationId(),
								Function.identity(), (x, y) -> x));
		return PageResponse.of(result,
				a -> MyApplicationItem.from(a, byApplication.get(a.getShipmentApplicationId())));
	}

	/**
	 * 지원받을 행을 값 조회로 정한 뒤 그 행만 FOR SHARE 로 읽음.
	 * (엔티티를 먼저 읽어 두면 잠금 조회가 영속성 컨텍스트의 옛 값을 돌려주므로, 잠그기 전에는 값만 조회)
	 */
	private Optional<Shipment> lockTarget(Long shipmentId, LocalDateTime now) {
		// Distinct transport plans bind applications to the chosen job, never a sibling's conditions.
		UUID groupId = shipmentRepository.findGroupIdById(shipmentId);
		Long targetId = groupId == null || shipmentRepository.hasDistinctPlans(groupId)
            ? shipmentId : shipmentRepository.findOpenIdInGroup(groupId, now);
		return targetId == null ? Optional.empty() : shipmentRepository.findByIdForShare(targetId);
	}

	/** saveAndFlush: 동시 요청으로 DB 부분 유일 인덱스에 걸리면 서버 검사와 같은 409 */
	private ShipmentApplication insert(ShipmentApplication application) {
		try {
			return applicationRepository.saveAndFlush(application);
		} catch (DataIntegrityViolationException e) {
			if (violates(e, ONE_ACTIVE_INDEX)) {
				throw BusinessException.conflict(DUPLICATE);
			}
			throw e;
		}
	}

	private static boolean violates(Throwable e, String constraint) {
		for (Throwable t = e; t != null; t = t.getCause()) {
			if (t instanceof org.hibernate.exception.ConstraintViolationException cve
					&& constraint.equals(cve.getConstraintName())) {
				return true;
			}
			if (t.getMessage() != null && t.getMessage().contains(constraint)) {
				return true;
			}
		}
		return false;
	}

	private static String cleanMessage(String raw) {
		if (raw == null || raw.isBlank()) {
			return null;
		}
		String m = raw.trim();
		if (m.length() > MESSAGE_MAX) {
			throw BusinessException.badRequest(MESSAGE_TOO_LONG);
		}
		return m;
	}

	/** 알림에 쓸 요청 이름: 제목, 없으면 경로 "경기 평택시 → 서울 성동구" (P3-4 선정 · 거절 알림도 씀) */
	static String displayTitle(Shipment s) {
		if (s.getTitle() != null && !s.getTitle().isBlank()) {
			return s.getTitle();
		}
		return s.getPickupSido() + " " + s.getPickupSigungu() + " → " + s.getDeliverySido() + " "
				+ s.getDeliverySigungu();
	}
}
