package com.bootcamp.backend.assignment.service;

import java.time.LocalDateTime;

import org.springframework.stereotype.Service;

import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository.ExpiryCandidate;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * 10번 #16 수락 대기(PENDING) 배차 자동 만료 (AssignmentExpiryScheduler 가 5분마다, 테스트는 직접 부름).
 * 트랜잭션을 걸지 않음 → 한 건씩 AssignmentDecisionService.expire(자기 트랜잭션)로 처리, 한 건이 실패해도 나머지는 계속.
 * 후보: 배차된 지 30분이 지났거나 상차 시각이 지난 PENDING → 기한(ShipmentAssignment.acceptDeadline)이 지난 것만.
 * 잠근 뒤 다시 확인하는 것은 expire 쪽 (그 사이 수락 · 거절됐으면 skipped).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AssignmentExpiryService {

	/** 최소 응답 시간 (기한 ≥ 배차 + 30분, 단 상차 시각으로 깎이는 행은 상차 시각 조건으로 고름) */
	private static final long MIN_MINUTES = 30;

	private final ShipmentAssignmentRepository assignmentRepository;
	private final AssignmentDecisionService decisionService;

	/** expired = 취소함, skipped = 잠근 뒤 보니 이미 처리됨, failed = 오류 (로그만 남기고 다음 건) */
	public record Result(int expired, int skipped, int failed) {
	}

	public Result expireDue(LocalDateTime now) {
		int expired = 0;
		int skipped = 0;
		int failed = 0;
		for (ExpiryCandidate c : assignmentRepository.findExpiryCandidates(AssignmentStatus.PENDING,
				now.minusMinutes(MIN_MINUTES), now)) {
			if (c.getPickupAt().isAfter(now) && !now.isAfter(ShipmentAssignment.acceptDeadline(c.getAssignedAt(), c.getPickupAt()))) {
				continue; // 아직 기한 전
			}
			try {
				if (decisionService.expire(c.getShipmentAssignmentId(), now)) {
					expired++;
				} else {
					skipped++;
				}
			} catch (RuntimeException e) {
				failed++;
				log.warn("수락 대기 배차 {} 자동 만료 실패", c.getShipmentAssignmentId(), e);
			}
		}
		if (expired + skipped + failed > 0) {
			log.info("수락 대기 배차 자동 만료: 취소 {} · 건너뜀 {} · 실패 {}", expired, skipped, failed);
		}
		return new Result(expired, skipped, failed);
	}
}
