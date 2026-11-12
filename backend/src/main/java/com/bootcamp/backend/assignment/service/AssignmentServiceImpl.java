package com.bootcamp.backend.assignment.service;

import java.util.EnumSet;
import java.util.List;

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
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.repository.DriverRepository;

import lombok.RequiredArgsConstructor;

/**
 * 기사 운행 내역. 출발 → 지점별 도착 · 완료 → 화주 완료 확인은 TripServiceImpl (P4-4).
 * 출발 전 취소는 P3-6a 에서 AssignmentDecisionServiceImpl.cancelByDriver 로 옮김 (경로 POST /api/assignments/{id}/cancel 은 그대로).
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
