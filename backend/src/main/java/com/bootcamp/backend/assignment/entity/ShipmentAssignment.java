package com.bootcamp.backend.assignment.entity;

import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.Set;

import org.hibernate.annotations.ColumnDefault;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.user.entity.Company;
import com.bootcamp.backend.user.entity.CompanyMember;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.vehicle.entity.Vehicle;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * 배차 - shipment_assignments (ver18, 1차 dispatches).
 * 요청 1건(트럭 1대)에 확정된 기사 · 차량. 재배차하면 예전 행은 끝내고(CANCELLED · REJECTED) 새 행.
 * 상태를 바꾸는 메서드는 연결된 shipments.status 도 같은 트랜잭션에서 함께 바꿉니다 (2차_내용 0-3 연결 규칙).
 * 상태 이력(B1)은 이 메서드를 부르는 서비스가 StatusHistoryService 로 기록합니다.
 */
@Entity
@Table(name = "shipment_assignments")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ShipmentAssignment {

	/** 기사의 "진행 중" 배차 (M4 최대 3건 · 차량 인수 차단). DELIVERED 는 트럭이 비었으므로 제외 (탈퇴 S6 은 DELIVERED 도 막음 → WithdrawalService) */
	public static final Set<AssignmentStatus> IN_PROGRESS = EnumSet.of(AssignmentStatus.PENDING,
			AssignmentStatus.ACCEPTED, AssignmentStatus.DEPARTED, AssignmentStatus.PICKED_UP);

	/** 끝난 배차 (요청당 진행 중 배차 1건 · 슬롯 UNIQUE 에서 빠지는 상태) */
	public static final Set<AssignmentStatus> CLOSED_WITHOUT_RUN = EnumSet.of(AssignmentStatus.REJECTED,
			AssignmentStatus.CANCELLED);

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long shipmentAssignmentId;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "shipment_id", nullable = false)
	private Shipment shipment;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "driver_id", nullable = false)
	private Driver driver;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "vehicle_id", nullable = false)
	private Vehicle vehicle;

	/** 지원서를 선정한 배차면 연결 (DB 는 복합 FK 로 같은 요청 · 기사 · 차량인지 확인). 회사 직접 배차는 NULL */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "shipment_application_id")
	private ShipmentApplication shipmentApplication;

	/** 운송 수행 사업체 (운송사 · 기사 본인 사업체). 정산 지급 대상 (P6) */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "carrier_company_id")
	private Company carrierCompany;

	/** 회사 소속으로 배차한 경우 그 소속 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "company_member_id")
	private CompanyMember companyMember;

	/** 배차를 만든 사람 (선정한 화주 · 회사 담당자, 정기 제안 수락이면 기사) */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "assigned_by_user_id", nullable = false)
	private User assignedByUser;

	@Enumerated(EnumType.STRING)
	@ColumnDefault("'PENDING'")
	@Column(nullable = false, length = 20)
	private AssignmentStatus status;

	@Column(nullable = false)
	private LocalDateTime assignedAt;

	private LocalDateTime acceptedAt;
	private LocalDateTime departedAt;
	private LocalDateTime pickedUpAt;
	/** 최종 하차 완료 (1차 completed_at) */
	private LocalDateTime deliveredAt;
	/** 배차가 끝난 시각 (완료 확인 · 취소 · 거절) */
	private LocalDateTime endedAt;

	/** 취소 · 거절 사유 */
	@Column(columnDefinition = "text")
	private String cancellationReason;

	/** 배차 연결 정보 (선정 · 직접 배차 · 정기 제안 수락이 같은 모양으로 넘김) */
	public record Assignee(Driver driver, Vehicle vehicle, Company carrierCompany, CompanyMember companyMember) {
	}

	/**
	 * 바로 확정된 배차 (ACCEPTED): 정기 운송 우선 제안 수락(P5, 기사가 이미 원한 것)용.
	 * 지원서 선정 · 회사 직접 배차는 여기가 아님 → 10번 #1 결정대로 PENDING (pending(…)) 후 기사가 수락 (accept(), P3-5).
	 * shipments REQUESTED → ASSIGNED.
	 */
	public static ShipmentAssignment accepted(Shipment shipment, Assignee assignee, ShipmentApplication application,
			User assignedBy) {
		ShipmentAssignment a = create(shipment, assignee, application, assignedBy, AssignmentStatus.ACCEPTED);
		a.acceptedAt = a.assignedAt;
		return a;
	}

	/** 회사 직접 배차 (지원서 없음, PENDING → 기사 수락 · 거절, P3-5). shipments REQUESTED → ASSIGNED */
	public static ShipmentAssignment pending(Shipment shipment, Assignee assignee, User assignedBy) {
		return pending(shipment, assignee, null, assignedBy);
	}

	/**
	 * P3-4 지원서 선정 배차 (PENDING, 10번 #1: 기사가 수락해야 ACCEPTED). application = SELECTED 로 바꾼 지원서.
	 * DB 복합 FK 로 지원서와 요청 · 기사 · 차량이 같아야 함. shipments REQUESTED → ASSIGNED
	 */
	public static ShipmentAssignment pending(Shipment shipment, Assignee assignee, ShipmentApplication application,
			User assignedBy) {
		return create(shipment, assignee, application, assignedBy, AssignmentStatus.PENDING);
	}

	private static ShipmentAssignment create(Shipment shipment, Assignee assignee, ShipmentApplication application,
			User assignedBy, AssignmentStatus status) {
		shipment.assign();
		ShipmentAssignment a = new ShipmentAssignment();
		a.shipment = shipment;
		a.driver = assignee.driver();
		a.vehicle = assignee.vehicle();
		a.carrierCompany = assignee.carrierCompany();
		a.companyMember = assignee.companyMember();
		a.shipmentApplication = application;
		a.assignedByUser = assignedBy;
		a.status = status;
		a.assignedAt = LocalDateTime.now();
		return a;
	}

	/**
	 * 10번 #16 수락 대기 배차의 응답 기한 (저장하지 않고 계산): min(배차 + 2시간, 상차 − 1시간),
	 * 단 배차 + 30분보다 이르지 않고 상차 시각보다 늦지 않음. 기한 "지남" = 지금이 기한보다 뒤 (HH:mm 정각까지는 수락 가능)
	 */
	public static LocalDateTime acceptDeadline(LocalDateTime assignedAt, LocalDateTime pickupAt) {
		LocalDateTime deadline = earlier(assignedAt.plusHours(2), pickupAt.minusHours(1));
		LocalDateTime floor = assignedAt.plusMinutes(30);
		if (deadline.isBefore(floor)) {
			deadline = floor;
		}
		return earlier(deadline, pickupAt);
	}

	/** 수락 대기(PENDING)일 때만 응답 기한, 아니면 null (응답 칸 acceptDeadline) */
	public LocalDateTime acceptDeadline() {
		return status == AssignmentStatus.PENDING ? acceptDeadline(assignedAt, shipment.getPickupAt()) : null;
	}

	/** 수락 대기인데 응답 기한이 지났는지 (수락 · 거절 409, 자동 만료 대상) */
	public boolean isAcceptDeadlinePassed(LocalDateTime now) {
		LocalDateTime deadline = acceptDeadline();
		return deadline != null && (now.isAfter(deadline) || !shipment.getPickupAt().isAfter(now));
	}

	private static LocalDateTime earlier(LocalDateTime a, LocalDateTime b) {
		return a.isBefore(b) ? a : b;
	}

	/** 기사 수락: PENDING → ACCEPTED */
	public void accept() {
		requireStatus(AssignmentStatus.PENDING, "수락");
		status = AssignmentStatus.ACCEPTED;
		acceptedAt = LocalDateTime.now();
	}

	/** 기사 거절: PENDING → REJECTED (사유 필수), shipments → REQUESTED */
	public void reject(String reason) {
		requireStatus(AssignmentStatus.PENDING, "거절");
		end(AssignmentStatus.REJECTED, requireReason(reason));
		shipment.reopen();
	}

	/** 출발: ACCEPTED → DEPARTED (shipments 는 ASSIGNED 유지) */
	public void depart() {
		requireStatus(AssignmentStatus.ACCEPTED, "출발");
		status = AssignmentStatus.DEPARTED;
		departedAt = LocalDateTime.now();
	}

	/** 상차 완료: DEPARTED → PICKED_UP, shipments → PICKED_UP */
	public void pickUp() {
		requireStatus(AssignmentStatus.DEPARTED, "상차 완료");
		status = AssignmentStatus.PICKED_UP;
		pickedUpAt = LocalDateTime.now();
		shipment.markPickedUp();
	}

	/** 최종 하차 완료: PICKED_UP → DELIVERED, shipments → DELIVERED (화주 완료 확인 전) */
	public void deliver() {
		requireStatus(AssignmentStatus.PICKED_UP, "하차 완료");
		status = AssignmentStatus.DELIVERED;
		deliveredAt = LocalDateTime.now();
		shipment.markDelivered();
	}

	/** 화주 완료 확인: DELIVERED → COMPLETED, shipments → COMPLETED (P4) */
	public void complete() {
		requireStatus(AssignmentStatus.DELIVERED, "완료 확인");
		end(AssignmentStatus.COMPLETED, null);
		shipment.complete();
	}

	/**
	 * 출발 전 취소: PENDING · ACCEPTED → CANCELLED (사유 필수), shipments → REQUESTED. 10번 #3 = 출발 전까지만.
	 * 여기는 "출발 전" 불변식만 지킴. 누가 어느 상태를 취소할 수 있는지 (기사 = ACCEPTED 만, 회사 = PENDING · ACCEPTED)는
	 * AssignmentDecisionServiceImpl 이 잠근 뒤 먼저 확인 (409)
	 */
	public void cancel(String reason) {
		if (status != AssignmentStatus.PENDING && status != AssignmentStatus.ACCEPTED) {
			throw BusinessException.badRequest("출발 전에만 취소할 수 있습니다.");
		}
		end(AssignmentStatus.CANCELLED, requireReason(reason));
		shipment.reopen();
	}

	public boolean isDrivenBy(Long userId) {
		return driver.getUser().getUserId().equals(userId);
	}

	public boolean isInProgress() {
		return IN_PROGRESS.contains(status);
	}

	private void end(AssignmentStatus to, String reason) {
		status = to;
		endedAt = LocalDateTime.now();
		cancellationReason = reason;
	}

	private static String requireReason(String reason) {
		if (reason == null || reason.isBlank()) {
			throw BusinessException.badRequest("사유를 입력해 주세요.");
		}
		return reason.trim();
	}

	private void requireStatus(AssignmentStatus expected, String action) {
		if (status != expected) {
			throw BusinessException.badRequest(
					"'" + action + "'은(는) '" + expected.getLabel() + "' 상태에서만 할 수 있습니다. (현재: " + status.getLabel() + ")");
		}
	}
}
