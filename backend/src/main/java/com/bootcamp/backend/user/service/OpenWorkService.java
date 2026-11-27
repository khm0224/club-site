package com.bootcamp.backend.user.service;

import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentApplication;
import com.bootcamp.backend.assignment.entity.ShipmentApplicationStatus;
import com.bootcamp.backend.assignment.repository.ShipmentApplicationRepository;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;
import com.bootcamp.backend.recurring.entity.RecurringOfferStatus;
import com.bootcamp.backend.recurring.entity.RecurringShipment;
import com.bootcamp.backend.recurring.entity.RecurringStatus;
import com.bootcamp.backend.recurring.repository.RecurringShipmentOfferRepository;
import com.bootcamp.backend.recurring.repository.RecurringShipmentRepository;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.request.repository.ShipmentRepository;

import lombok.RequiredArgsConstructor;

/**
 * 계정을 닫기 전(탈퇴 S6 · 영구 정지 3차 C1 ④)에 같이 쓰는 두 가지:
 * 1) 진행 중인 운송이 남았는지 — 있으면 닫을 수 없음 (역할 플래그가 아니라 실제 요청 · 배차 기록으로 판단)
 * 2) 남은 "열린 일" 정리 — 검토 중 지원서 철회, 내 정기 규칙 종료, 받은 대기 제안 닫기, 우선 기사 지정 해제
 * 운송 기록(요청 · 배차 · 이력 · 정산)은 지우지 않음.
 */
@Service
@RequiredArgsConstructor
public class OpenWorkService {

	/** 화주가 계정을 닫을 수 없는 내 요청 상태 (완료 확인 전 DELIVERED 포함) */
	static final Set<ShipmentStatus> REQUESTER_BLOCKING = EnumSet.of(ShipmentStatus.REQUESTED,
			ShipmentStatus.ASSIGNED, ShipmentStatus.PICKED_UP, ShipmentStatus.DELIVERED);

	/**
	 * 기사가 계정을 닫을 수 없는 내 배차 상태. ShipmentAssignment.IN_PROGRESS(트럭이 찬 상태)에 DELIVERED 를 더함
	 * → 화주 완료 확인 · 정산이 남은 운송이 있으면 막음
	 */
	static final Set<AssignmentStatus> DRIVER_BLOCKING = EnumSet.of(AssignmentStatus.PENDING,
			AssignmentStatus.ACCEPTED, AssignmentStatus.DEPARTED, AssignmentStatus.PICKED_UP,
			AssignmentStatus.DELIVERED);

	/** 무엇이 계정을 닫는 것을 막는가 */
	public enum Blocker {
		NONE, REQUESTER, DRIVER
	}

	private final ShipmentRepository shipmentRepository;
	private final ShipmentAssignmentRepository shipmentAssignmentRepository;
	private final ShipmentApplicationRepository shipmentApplicationRepository;
	private final RecurringShipmentRepository recurringShipmentRepository;
	private final RecurringShipmentOfferRepository recurringShipmentOfferRepository;

	/** 이 기사에게 진행 중인 운송이 있는지 (수락 대기 ~ 하차 완료, 화주 완료 확인 전). 그동안은 연락처를 바꿀 수 없음 */
	@Transactional(readOnly = true)
	public boolean driverHasOpenWork(Long userId) {
		return shipmentAssignmentRepository.existsByDriver_User_UserIdAndStatusIn(userId, DRIVER_BLOCKING);
	}

	@Transactional(readOnly = true)
	public Blocker blocker(Long userId) {
		if (shipmentRepository.existsBySenderUser_UserIdAndStatusIn(userId, REQUESTER_BLOCKING)) {
			return Blocker.REQUESTER;
		}
		if (shipmentAssignmentRepository.existsByDriver_User_UserIdAndStatusIn(userId, DRIVER_BLOCKING)) {
			return Blocker.DRIVER;
		}
		return Blocker.NONE;
	}

	/**
	 * 계정을 못 닫게 막는 것을 사람이 찾을 수 있게 적은 글 (영구 정지 거절 문구용). 예: "운송번호 37 (배차 대기) 외 1건".
	 * 목록 화면에서 안 보이는 것(상차 시각이 지난 채 배차 대기로 남은 요청, 완료 확인 전 하차 완료 등)도 번호와 상태로 알 수 있음
	 */
	@Transactional(readOnly = true)
	public String describeBlocker(Long userId, Blocker blocker) {
		List<String> items = switch (blocker) {
		case REQUESTER -> shipmentRepository.findBySenderUser_UserIdAndStatusInOrderByShipmentIdAsc(userId, REQUESTER_BLOCKING).stream()
				.map(s -> "운송번호 " + s.getShipmentId() + " (" + s.getStatus().getLabel() + ")").toList();
		case DRIVER -> shipmentAssignmentRepository.findByDriver_User_UserIdAndStatusInOrderByShipmentAssignmentIdAsc(userId, DRIVER_BLOCKING).stream()
				.map(a -> "운송번호 " + a.getShipment().getShipmentId() + " (" + a.getStatus().getLabel() + ")").toList();
		case NONE -> List.of();
		};
		if (items.isEmpty()) {
			return "";
		}
		return items.get(0) + (items.size() > 1 ? " 외 " + (items.size() - 1) + "건" : "");
	}

	/**
	 * 남은 열린 일 정리 (부르는 쪽 트랜잭션에 함께 들어감).
	 * 정기 배송 (P5): 화주는 내 규칙을 모두 종료(새 요청이 더 만들어지지 않게), 기사는 받은 대기 제안을 닫고(그 요청이 다시 일반 공개됨)
	 * 우선 기사로 지정된 규칙에서 빠짐. 응답할 수 없는 제안이 요청을 최대 24시간 숨기는 것을 막음
	 */
	@Transactional
	public void closeOpenItems(Long userId) {
		shipmentApplicationRepository.findByDriver_User_UserIdAndStatus(userId, ShipmentApplicationStatus.PENDING)
				.forEach(ShipmentApplication::withdraw);
		LocalDateTime now = LocalDateTime.now();
		recurringShipmentRepository.findByCreatedByUser_UserIdAndStatusNot(userId, RecurringStatus.ENDED)
				.forEach(RecurringShipment::end);
		recurringShipmentOfferRepository.findByDriver_User_UserIdAndStatus(userId, RecurringOfferStatus.PENDING)
				.forEach(o -> o.cancel(now));
		recurringShipmentRepository.findByPreferredDriver_User_UserId(userId)
				.forEach(RecurringShipment::clearPreferredDriver);
	}
}
