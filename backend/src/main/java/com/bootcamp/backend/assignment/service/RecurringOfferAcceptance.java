package com.bootcamp.backend.assignment.service;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentApplication;
import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.notification.entity.NotificationType;
import com.bootcamp.backend.notification.service.NotificationService;
import com.bootcamp.backend.recurring.entity.RecurringShipmentOffer;
import com.bootcamp.backend.recurring.repository.RecurringShipmentOfferRepository.AcceptRef;
import com.bootcamp.backend.recurring.service.RecurringOfferService;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.repository.ShipmentRepository;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.repository.DriverRepository;
import com.bootcamp.backend.user.service.UserBlockService;
import com.bootcamp.backend.vehicle.entity.Vehicle;
import com.bootcamp.backend.vehicle.repository.VehicleRepository;

import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;

/**
 * P5-4 정기 운송 우선 제안 수락 (POST /api/offers/{offerId}/accept): 지원 · 선정 없이 배차를 바로 ACCEPTED 로 만듦.
 * 배차는 선정 · 직접 배차와 같은 배차 생성 함수(AssignmentCreator), 조건 검사도 같은 EligibilityService.
 * 잠금 순서: (묶음 기준 행) → 제안이 걸린 요청 행 → 제안 → 기사 → 차량 → 자동 거절할 나머지 지원서.
 *   선정(기준 행 → 요청 행 → 지원서 → 기사 → 차량 → 나머지 지원서) · 직접 배차와 같은 방향 (지원서 자리에 제안).
 * a. 값 조회(엔티티 안 읽음): 없는 제안 404, 남의 제안 403
 * b. 묶음 기준 행 FOR UPDATE → 제안이 걸린 그 행 FOR UPDATE (다른 행으로 옮기지 않음)
 * c. 제안 FOR UPDATE → 대기 중 · 기한 전 · 요청이 배차 대기인지 (RecurringOfferService.requireMyOpenOffer, khm 의 메시지)
 * d. 기사 FOR UPDATE → 화주와 차단 관계면 409 (아무것도 안 바꿈)
 * e. 조건 검사(쓸 차) → 그 차 FOR UPDATE + 새로 읽기 → 같은 차로 다시 검사. 실패는 기사에게 그대로 (P3-5 배차 수락과 같음)
 * f. 배차 ACCEPTED (AssignmentCreator: 운송사 · 소속 → 배차 INSERT → 요청 ASSIGNED → 이력 2행) → 제안 ACCEPTED
 * g. 나머지 PENDING 자동 거절 (선정과 같은 규칙, 보통은 없음) → 알림: 화주 수락 알림, 거절된 기사 APPLICATION_REJECTED
 */
@Service
@Transactional
@RequiredArgsConstructor
public class RecurringOfferAcceptance {

	static final String BLOCKED = "수락할 수 없는 제안입니다.";
	private static final String DRIVER_ONLY = "기사 회원만 이용할 수 있습니다.";

	private final RecurringOfferService offerService;
	private final ShipmentRepository shipmentRepository;
	private final DriverRepository driverRepository;
	private final VehicleRepository vehicleRepository;
	private final EligibilityService eligibilityService;
	private final AssignmentCreator assignmentCreator;
	private final ReviewSupport support;
	private final NotificationService notificationService;
	private final UserBlockService userBlockService;
	private final EntityManager entityManager;
	private final Clock clock;

	/** 만든 배차 번호를 돌려줌 */
	public Long accept(Long userId, Long offerId) {
		AcceptRef ref = offerService.requireMyOfferRef(userId, offerId);

		if (ref.getGroupId() != null) {
			shipmentRepository.findByIdForUpdate(shipmentRepository.findAnchorIdInGroup(ref.getGroupId()));
		}
		Shipment row = shipmentRepository.findByIdForUpdate(ref.getShipmentId())
				.orElseThrow(() -> BusinessException.notFound(ReviewSupport.NOT_FOUND));
		RecurringShipmentOffer offer = offerService.requireMyOpenOffer(userId, offerId);
		// fee 브랜치: 선불 입금 확인 전에는 정기 우선 제안도 수락 못 함 (공개 모집 · 직접 배차와 같은 규칙)
		if (row.awaitingPrepayment()) {
			throw BusinessException.conflict("화주의 선불 입금이 확인된 뒤에 수락할 수 있어요.");
		}

		Driver driver = driverRepository.findByUserIdForUpdateTimeout(userId)
				.orElseThrow(() -> BusinessException.forbidden(DRIVER_ONLY));
		// P6 차단 (B5): 화주와 차단 관계면 배차하지 않음 (기사 잠금 뒤, 아직 아무것도 안 바꿈)
		if (userBlockService.isBlockedBetween(userId, row.getSenderUser().getUserId())) {
			throw BusinessException.conflict(BLOCKED);
		}
		Vehicle picked = eligibilityService.assertEligible(driver, row, null);
		Vehicle vehicle = vehicleRepository.findByIdForUpdate(picked.getVehicleId())
				.orElseThrow(() -> BusinessException.badRequest(EligibilityService.NO_VEHICLE));
		entityManager.refresh(vehicle); // 잠금 전에 읽어 둔 차 상태가 아니라 잠근 뒤의 값으로 다시 검사
		eligibilityService.assertEligible(driver, row, vehicle.getVehicleId());

		ShipmentAssignment assignment = assignmentCreator.create(row, driver, vehicle, null, userId,
				AssignmentStatus.ACCEPTED);
		offerService.markAccepted(offer, assignment);
		// 자동 거절한 사람은 비워 둠 (화주 · 담당자가 고른 것이 아님)
		List<ShipmentApplication> rejected = support.autoReject(row, null, null, LocalDateTime.now(clock));

		notificationService.send(row.getSenderUser().getUserId(), NotificationType.SHIPMENT_STATUS_CHANGED,
				"우선 기사님이 정기 운송을 수락했습니다",
				driver.getUser().getName() + " 기사님이 [" + ApplicationServiceImpl.displayTitle(row)
						+ "] 정기 운송 우선 제안을 수락해 배차가 확정되었습니다.",
				row.getShipmentId());
		rejected.forEach(a -> support.notifyRejected(a, ReviewSupport.AUTO_REJECT));
		return assignment.getShipmentAssignmentId();
	}
}
