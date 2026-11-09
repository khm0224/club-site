package com.bootcamp.backend.assignment.service;

import java.util.EnumSet;
import java.util.List;
import java.util.function.Consumer;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.dto.AssignmentResponse;
import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.history.service.StatusHistoryService;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.repository.DriverRepository;

import lombok.RequiredArgsConstructor;

/**
 * 기사 운행 진행 · 내역. P0: 1차 단계(출발 → 상차 → 하차)를 ver18 상태로 옮김 + 상태 이력 기록.
 * 1차 "하차 완료" = ver18 DELIVERED (화주 완료 확인 → COMPLETED 는 P4). 경유지 · 지점 실행 기록도 P4.
 */
@Service
@Transactional
@RequiredArgsConstructor
public class AssignmentServiceImpl implements AssignmentService {

	/** 진행 중 화면: 확정 ~ 상차 완료 (수락 대기 PENDING 은 P3 의 수락 화면에서) */
	private static final EnumSet<AssignmentStatus> ACTIVE =
			EnumSet.of(AssignmentStatus.ACCEPTED, AssignmentStatus.DEPARTED, AssignmentStatus.PICKED_UP);

	private final ShipmentAssignmentRepository assignmentRepository;
	private final DriverRepository driverRepository;
	private final StatusHistoryService statusHistoryService;

	/**
	 * filter: ACTIVE(진행 중) / DELIVERED(하차 완료 · 화주 확인 대기) / COMPLETED(기사 입장의 완료 = 하차 완료 + 화주 확인 완료)
	 * / CANCELLED(취소 · 거절, 1차 CANCELED 도 허용) / 그 외 전체
	 */
	@Override
	@Transactional(readOnly = true)
	public PageResponse<AssignmentResponse> getMyAssignments(Long userId, String filter, int page, int size) {
		Long driverId = getDriver(userId).getDriverId();
		Pageable pageable = PageRequest.of(Math.max(page, 1) - 1, Math.clamp(size, 1, 50),
				Sort.by("shipmentAssignmentId").descending());

		var result = switch (filter == null ? "ALL" : filter.toUpperCase()) {
			case "ACTIVE" -> assignmentRepository.findByDriver_DriverIdAndStatusIn(driverId, ACTIVE, pageable);
			case "DELIVERED" -> assignmentRepository.findByDriver_DriverIdAndStatusIn(driverId,
					EnumSet.of(AssignmentStatus.DELIVERED), pageable);
			case "COMPLETED" -> assignmentRepository.findByDriver_DriverIdAndStatusIn(driverId,
					EnumSet.of(AssignmentStatus.DELIVERED, AssignmentStatus.COMPLETED), pageable);
			case "CANCELLED", "CANCELED" -> assignmentRepository.findByDriver_DriverIdAndStatusIn(driverId,
					EnumSet.of(AssignmentStatus.CANCELLED, AssignmentStatus.REJECTED), pageable);
			default -> assignmentRepository.findByDriver_DriverId(driverId, pageable);
		};
		return PageResponse.of(result, AssignmentResponse::from);
	}

	@Override
	@Transactional(readOnly = true)
	public List<AssignmentResponse> getCurrent(Long userId) {
		Long driverId = getDriver(userId).getDriverId();
		return assignmentRepository.findByDriver_DriverIdAndStatusInOrderByAssignedAtAsc(driverId, ACTIVE).stream()
				.map(AssignmentResponse::from)
				.toList();
	}

	@Override
	@Transactional(readOnly = true)
	public AssignmentResponse getDetail(Long userId, Long assignmentId) {
		return AssignmentResponse.from(getMyAssignment(userId, assignmentId));
	}

	@Override
	public AssignmentResponse depart(Long userId, Long assignmentId) {
		return change(userId, assignmentId, ShipmentAssignment::depart, null);
	}

	@Override
	public AssignmentResponse pickUp(Long userId, Long assignmentId) {
		return change(userId, assignmentId, ShipmentAssignment::pickUp, null);
	}

	@Override
	public AssignmentResponse deliver(Long userId, Long assignmentId) {
		return change(userId, assignmentId, ShipmentAssignment::deliver, null);
	}

	@Override
	public AssignmentResponse cancel(Long userId, Long assignmentId, String reason) {
		return change(userId, assignmentId, a -> a.cancel(reason), reason);
	}

	/**
	 * 상태 변경은 ShipmentAssignment 메서드가 현재 상태를 확인하고 shipments 상태도 같이 바꿈.
	 * 그 뒤 같은 트랜잭션에서 배차 이력 1행 + (요청 상태가 바뀌었으면) 요청 이력 1행.
	 */
	private AssignmentResponse change(Long userId, Long assignmentId, Consumer<ShipmentAssignment> action,
			String reason) {
		ShipmentAssignment assignment = getMyAssignment(userId, assignmentId);
		AssignmentStatus assignmentBefore = assignment.getStatus();
		ShipmentStatus shipmentBefore = assignment.getShipment().getStatus();

		action.accept(assignment);

		statusHistoryService.recordAssignment(assignment, assignmentBefore, userId, reason);
		if (assignment.getShipment().getStatus() != shipmentBefore) {
			statusHistoryService.recordShipment(assignment.getShipment(), shipmentBefore, userId, reason);
		}
		return AssignmentResponse.from(assignment);
	}

	private ShipmentAssignment getMyAssignment(Long userId, Long assignmentId) {
		ShipmentAssignment assignment = assignmentRepository.findWithAllByShipmentAssignmentId(assignmentId)
				.orElseThrow(() -> BusinessException.notFound("배차 정보를 찾을 수 없습니다."));
		if (!assignment.isDrivenBy(userId)) {
			throw BusinessException.forbidden("내 운송만 처리할 수 있습니다.");
		}
		return assignment;
	}

	private Driver getDriver(Long userId) {
		return driverRepository.findByUser_UserId(userId)
				.orElseThrow(() -> BusinessException.forbidden("기사 회원만 이용할 수 있습니다."));
	}
}
