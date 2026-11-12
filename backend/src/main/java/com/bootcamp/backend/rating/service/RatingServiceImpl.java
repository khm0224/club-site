package com.bootcamp.backend.rating.service;

import java.time.Clock;
import java.time.LocalDateTime;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.rating.dto.RatingItem;
import com.bootcamp.backend.rating.dto.RatingRequest;
import com.bootcamp.backend.rating.dto.RatingStatus;
import com.bootcamp.backend.rating.dto.RatingSummary;
import com.bootcamp.backend.rating.entity.Rating;
import com.bootcamp.backend.rating.entity.RatingDirection;
import com.bootcamp.backend.rating.repository.RatingRepository;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.repository.ShipmentRepository;
import com.bootcamp.backend.user.entity.User;

import lombok.RequiredArgsConstructor;

/**
 * P6-3 평가.
 * - 완료(COMPLETED)된 배차의 당사자만: 기사 = 그 배차의 기사, 화주 = 요청을 보낸 사람 (서버 검사)
 * - 방향별 1번 (ux_rating_once), 자기 평가 불가 (chk_rating_not_self), 1~5점
 * - 화주 쪽은 요청 번호로 받음: 요청의 마지막 완료 배차 (재배차돼도 실제로 운송을 마친 배차)
 */
@Service
@Transactional
@RequiredArgsConstructor
public class RatingServiceImpl implements RatingService {

	private static final String ALREADY = "이 운송은 이미 평가했습니다.";

	private final RatingRepository ratingRepository;
	private final ShipmentAssignmentRepository assignmentRepository;
	private final ShipmentRepository shipmentRepository;
	private final Clock clock;

	@Override
	public RatingItem rateShipper(Long userId, Long assignmentId, RatingRequest request) {
		ShipmentAssignment a = myAssignment(userId, assignmentId);
		requireCompleted(a);
		return save(a, RatingDirection.DRIVER_TO_SHIPPER, a.getDriver().getUser(), a.getShipment().getSenderUser(),
				request);
	}

	@Override
	public RatingItem rateDriver(Long userId, Long shipmentId, RatingRequest request) {
		ShipmentAssignment a = completedOfMyShipment(userId, shipmentId);
		return save(a, RatingDirection.SHIPPER_TO_DRIVER, a.getShipment().getSenderUser(), a.getDriver().getUser(),
				request);
	}

	@Override
	@Transactional(readOnly = true)
	public RatingStatus statusForDriver(Long userId, Long assignmentId) {
		ShipmentAssignment a = myAssignment(userId, assignmentId);
		return status(a, RatingDirection.DRIVER_TO_SHIPPER, RatingDirection.SHIPPER_TO_DRIVER,
				a.getShipment().getSenderUser().getName());
	}

	@Override
	@Transactional(readOnly = true)
	public RatingStatus statusForShipper(Long userId, Long shipmentId) {
		Shipment s = myShipment(userId, shipmentId);
		return assignmentRepository
				.findFirstByShipment_ShipmentIdAndStatusNotInOrderByShipmentAssignmentIdDesc(s.getShipmentId(),
						ShipmentAssignment.CLOSED_WITHOUT_RUN)
				.map(a -> status(a, RatingDirection.SHIPPER_TO_DRIVER, RatingDirection.DRIVER_TO_SHIPPER,
						a.getDriver().getUser().getName()))
				.orElse(new RatingStatus(false, null, null, null));
	}

	@Override
	@Transactional(readOnly = true)
	public RatingSummary summary(Long userId) {
		RatingRepository.Summary s = ratingRepository.summarize(userId);
		Double avg = s.getAverage() == null ? null : Math.round(s.getAverage() * 10) / 10.0;
		return new RatingSummary(userId, avg, s.getCount(),
				ratingRepository.findTop5ByRatedUser_UserIdOrderByRatingIdDesc(userId).stream()
						.map(RatingItem::from).toList());
	}

	// ===== 내부 =====

	private RatingItem save(ShipmentAssignment a, RatingDirection direction, User rater, User rated,
			RatingRequest request) {
		if (rater.getUserId().equals(rated.getUserId())) {
			throw BusinessException.badRequest("자기 자신은 평가할 수 없습니다.");
		}
		if (ratingRepository.existsByShipmentAssignment_ShipmentAssignmentIdAndDirection(a.getShipmentAssignmentId(),
				direction)) {
			throw BusinessException.conflict(ALREADY);
		}
		String comment = request.comment() == null || request.comment().isBlank() ? null : request.comment().trim();
		try {
			Rating r = ratingRepository.saveAndFlush(Rating.of(a, direction, rater, rated,
					request.score().shortValue(), comment, LocalDateTime.now(clock)));
			return RatingItem.from(r);
		} catch (DataIntegrityViolationException e) {
			// 두 번 동시에 누른 경우 (ux_rating_once)
			throw BusinessException.conflict(ALREADY);
		}
	}

	private RatingStatus status(ShipmentAssignment a, RatingDirection mine, RatingDirection received,
			String targetName) {
		Long id = a.getShipmentAssignmentId();
		RatingItem m = ratingRepository.findByShipmentAssignment_ShipmentAssignmentIdAndDirection(id, mine)
				.map(RatingItem::from).orElse(null);
		RatingItem r = ratingRepository.findByShipmentAssignment_ShipmentAssignmentIdAndDirection(id, received)
				.map(RatingItem::from).orElse(null);
		return new RatingStatus(a.getStatus() == AssignmentStatus.COMPLETED && m == null, targetName, m, r);
	}

	private ShipmentAssignment myAssignment(Long userId, Long assignmentId) {
		ShipmentAssignment a = assignmentRepository.findWithAllByShipmentAssignmentId(assignmentId)
				.orElseThrow(() -> BusinessException.notFound("배차 정보를 찾을 수 없습니다."));
		if (!a.isDrivenBy(userId)) {
			throw BusinessException.forbidden("내 운송만 평가할 수 있습니다.");
		}
		return a;
	}

	private Shipment myShipment(Long userId, Long shipmentId) {
		Shipment s = shipmentRepository.findById(shipmentId)
				.orElseThrow(() -> BusinessException.notFound("요청을 찾을 수 없습니다."));
		if (!s.isOwnedBy(userId)) {
			throw BusinessException.forbidden("내 요청만 평가할 수 있습니다.");
		}
		return s;
	}

	private ShipmentAssignment completedOfMyShipment(Long userId, Long shipmentId) {
		Shipment s = myShipment(userId, shipmentId);
		ShipmentAssignment a = assignmentRepository
				.findFirstByShipment_ShipmentIdAndStatusNotInOrderByShipmentAssignmentIdDesc(s.getShipmentId(),
						ShipmentAssignment.CLOSED_WITHOUT_RUN)
				.orElseThrow(() -> BusinessException.conflict("완료된 운송만 평가할 수 있습니다."));
		requireCompleted(a);
		return a;
	}

	private static void requireCompleted(ShipmentAssignment a) {
		if (a.getStatus() != AssignmentStatus.COMPLETED) {
			throw BusinessException.conflict("완료된 운송만 평가할 수 있습니다. (현재: " + a.getStatus().getLabel() + ")");
		}
	}
}
