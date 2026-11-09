package com.bootcamp.backend.history.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.history.entity.HistoryTargetType;
import com.bootcamp.backend.history.entity.ShipmentStatusHistory;
import com.bootcamp.backend.history.repository.ShipmentStatusHistoryRepository;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.repository.UserRepository;

import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;

/**
 * 상태 이력 기록 도구 (2차_내용 P0-5, 4-2 B1). 상태를 바꾸는 서비스 메서드에서 <b>같은 트랜잭션으로</b> 호출합니다.
 * (트랜잭션 밖에서 부르면 MANDATORY 라서 바로 에러 → 이력만 따로 저장되는 실수를 막음)
 *
 * <pre>
 * ShipmentStatus before = shipment.getStatus();
 * shipment.cancelByRequester();
 * statusHistoryService.recordShipment(shipment, before, userId, reason);
 * </pre>
 *
 * 규칙 (DB CHECK 와 같음): 배차 이력이면 배차 필수 · 같은 상태로의 변경 불가 · CANCELLED · REJECTED 는 사유 필수.
 * changedByUserId = null 이면 시스템(스케줄러 · 자동 처리)으로 기록.
 */
@Service
@RequiredArgsConstructor
public class StatusHistoryService {

	private final ShipmentStatusHistoryRepository repository;
	private final UserRepository userRepository;
	private final EntityManager entityManager;

	/** 요청 상태 변경. toStatus = shipment 의 지금 상태. from = null 이면 처음 생성 */
	@Transactional(propagation = Propagation.MANDATORY)
	public void recordShipment(Shipment shipment, ShipmentStatus from, Long changedByUserId, String reason) {
		save(HistoryTargetType.SHIPMENT, shipment, null, name(from), shipment.getStatus().name(), changedByUserId,
				reason);
	}

	/** 배차 상태 변경. toStatus = assignment 의 지금 상태. from = null 이면 처음 생성 */
	@Transactional(propagation = Propagation.MANDATORY)
	public void recordAssignment(ShipmentAssignment assignment, AssignmentStatus from, Long changedByUserId,
			String reason) {
		save(HistoryTargetType.ASSIGNMENT, assignment.getShipment(), assignment, name(from),
				assignment.getStatus().name(), changedByUserId, reason);
	}

	/** 2차_내용 P0-5 의 원래 모양 (번호로 기록). assignmentId 는 SHIPMENT 면 null */
	@Transactional(propagation = Propagation.MANDATORY)
	public void record(HistoryTargetType target, Long shipmentId, Long assignmentId, String fromStatus,
			String toStatus, Long changedByUserId, String reason) {
		Shipment shipment = entityManager.getReference(Shipment.class, shipmentId);
		ShipmentAssignment assignment = assignmentId == null ? null
				: entityManager.getReference(ShipmentAssignment.class, assignmentId);
		save(target, shipment, assignment, fromStatus, toStatus, changedByUserId, reason);
	}

	private void save(HistoryTargetType target, Shipment shipment, ShipmentAssignment assignment, String from,
			String to, Long changedByUserId, String reason) {
		// DB CHECK 와 같은 규칙. 어기면 저장 때 DB 에러 → 그 전에 원인이 보이게 멈춤
		if ((target == HistoryTargetType.ASSIGNMENT) != (assignment != null)) {
			throw new IllegalStateException("배차 이력은 배차 번호가 필요하고, 요청 이력은 배차 번호가 없어야 합니다.");
		}
		if (to.equals(from)) {
			throw new IllegalStateException("같은 상태로는 이력을 남기지 않습니다: " + to);
		}
		boolean needsReason = "CANCELLED".equals(to) || "REJECTED".equals(to);
		if (needsReason && (reason == null || reason.isBlank())) {
			throw BusinessException.badRequest("사유를 입력해 주세요.");
		}
		User changedBy = changedByUserId == null ? null : userRepository.getReferenceById(changedByUserId);
		repository.save(ShipmentStatusHistory.of(target, shipment, assignment, from, to, changedBy,
				reason == null || reason.isBlank() ? null : reason.trim()));
	}

	private static String name(Enum<?> e) {
		return e == null ? null : e.name();
	}
}
