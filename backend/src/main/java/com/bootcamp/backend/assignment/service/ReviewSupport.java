package com.bootcamp.backend.assignment.service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

import org.springframework.stereotype.Component;

import com.bootcamp.backend.assignment.entity.ShipmentApplication;
import com.bootcamp.backend.assignment.repository.CompanyDispatchRepository.DispatchRef;
import com.bootcamp.backend.assignment.repository.ShipmentApplicationRepository;
import com.bootcamp.backend.assignment.repository.ShipmentApplicationRepository.ReviewRef;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.notification.entity.NotificationType;
import com.bootcamp.backend.notification.service.NotificationService;
import com.bootcamp.backend.recurring.service.RecurringOfferService;
import com.bootcamp.backend.request.entity.RequestType;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.request.repository.ShipmentRepository;
import com.bootcamp.backend.user.entity.CompanyMember;
import com.bootcamp.backend.user.entity.CompanyRole;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.entity.MemberStatus;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.repository.CompanyMemberRepository;
import com.bootcamp.backend.vehicle.entity.Vehicle;

import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;

/**
 * 화주 쪽 배차 처리 공통 (P3-4 지원서 선정 · P3-5b 회사 직접 배차): 권한 · 요청 행 잠금 · 자동 거절 · 조건 검사 · 거절 알림.
 * 부르는 쪽의 트랜잭션 안에서만 씀.
 */
@Component
@RequiredArgsConstructor
class ReviewSupport {

	static final String AUTO_REJECT = "다른 기사님이 선정되었습니다.";
	static final String NOT_FOUND = "요청을 찾을 수 없습니다.";
	static final String TAKEN = "이미 배차된 요청입니다.";

	private final ShipmentRepository shipmentRepository;
	private final ShipmentApplicationRepository applicationRepository;
	private final CompanyMemberRepository companyMemberRepository;
	private final EligibilityService eligibilityService;
	private final NotificationService notificationService;
	private final RecurringOfferService recurringOfferService;
	private final EntityManager entityManager;

	/** 요청자 칸 (권한 판단) */
	record Owner(RequestType type, Long senderUserId, Long senderCompanyId) {

		static Owner of(Shipment s) {
			return new Owner(s.getRequestType(), s.getSenderUser().getUserId(),
					s.getSenderCompany() == null ? null : s.getSenderCompany().getCompanyId());
		}

		static Owner of(ReviewRef r) {
			return new Owner(r.getRequestType(), r.getSenderUserId(), r.getSenderCompanyId());
		}

		static Owner of(DispatchRef r) {
			return new Owner(r.getRequestType(), r.getSenderUserId(), r.getSenderCompanyId());
		}
	}

	// ===== 권한 (10번 #12) =====

	/** 보기: 보낸 사람 본인, 회사 요청이면 그 회사 ACTIVE 소속 누구나 */
	boolean canView(Long userId, Owner o) {
		return Objects.equals(o.senderUserId(), userId)
				|| (o.type() == RequestType.COMPANY && activeMember(userId, o.senderCompanyId()).isPresent());
	}

	/**
	 * 처리(선정 · 거절 · 직접 배차): 개인 요청 = 보낸 사람 본인, 회사 요청 = 그 회사 ACTIVE 소속 중 ADMIN · DISPATCHER.
	 * outsiderMessage = 본인 · 소속이 아님 (403), roleMessage = 소속이지만 ADMIN · DISPATCHER 아님 (403)
	 */
	void requireReviewer(Long userId, Owner o, String outsiderMessage, String roleMessage) {
		if (o.type() != RequestType.COMPANY) {
			if (!Objects.equals(o.senderUserId(), userId)) {
				throw BusinessException.forbidden(outsiderMessage);
			}
			return;
		}
		CompanyMember m = activeMember(userId, o.senderCompanyId())
				.orElseThrow(() -> BusinessException.forbidden(outsiderMessage));
		if (!m.hasRole(CompanyRole.ADMIN) && !m.hasRole(CompanyRole.DISPATCHER)) {
			throw BusinessException.forbidden(roleMessage);
		}
	}

	private Optional<CompanyMember> activeMember(Long userId, Long companyId) {
		if (companyId == null) {
			return Optional.empty();
		}
		return companyMemberRepository.findByUser_UserIdAndStatus(userId, MemberStatus.ACTIVE).stream()
				.filter(m -> m.getCompany().getCompanyId().equals(companyId)).findFirst();
	}

	// ===== 잠금 · 배차 =====

	/**
	 * 배차할 요청 행을 잠가서 돌려줌. 묶음은 기준 행(번호가 가장 작은 행, 상태 무관)을 먼저 잠가 같은 묶음 처리끼리 차례로.
	 * 그 행이 REQUESTED 면 그 행 (상차가 지났으면 뒤의 조건 검사가 400). 배차됐으면 묶음은 남은 가장 작은 행, 없으면 409
	 * (남은 행은 정기 우선 제안이 없는 행을 먼저 고름, findOpenIdInGroup). 고른 행에 제안이 걸려 있으면 409 (P5-4)
	 */
	Shipment lockRow(Long shipmentId, UUID groupId, LocalDateTime now) {
		Shipment row = lockOpenRow(shipmentId, groupId, now);
		// P5-4: 잠근 행에 정기 우선 제안이 걸려 있으면 409 (기한 지난 제안은 닫고 통과). 요청 행 → 제안 순서
		recurringOfferService.requireNoActiveOffer(row);
		return row;
	}

	private Shipment lockOpenRow(Long shipmentId, UUID groupId, LocalDateTime now) {
		if (groupId != null) {
			shipmentRepository.findByIdForUpdate(shipmentRepository.findAnchorIdInGroup(groupId));
		}
		Shipment row = shipmentRepository.findByIdForUpdate(shipmentId)
				.orElseThrow(() -> BusinessException.notFound(NOT_FOUND));
		if (row.getStatus() == ShipmentStatus.REQUESTED) {
			return row;
		}
		Long openId = groupId == null || shipmentRepository.hasDistinctPlans(groupId) ? null : shipmentRepository.findOpenIdInGroup(groupId, now);
		if (openId == null) {
			throw BusinessException.conflict(TAKEN);
		}
		return shipmentRepository.findByIdForUpdate(openId).orElseThrow(() -> BusinessException.conflict(TAKEN));
	}

	/** lockRow 와 같은 규칙으로 배차될 행을 잠그지 않고 찾음 (화면 미리 보기). 없으면 null = "이미 배차된 요청입니다." */
	Shipment previewRow(Shipment shipment, LocalDateTime now) {
		if (shipment.getStatus() == ShipmentStatus.REQUESTED) {
			return shipment;
		}
		Long openId = shipment.getGroupId() == null || shipmentRepository.hasDistinctPlans(shipment.getGroupId()) ? null
				: shipmentRepository.findOpenIdInGroup(shipment.getGroupId(), now);
		return openId == null ? null : shipmentRepository.findById(openId).orElse(null);
	}

	/**
	 * 단독·서로 다른 계획 = 같은 행의 나머지 PENDING. 같은 조건의 묶음 = 남은 공개 행이 없을 때 묶음 전체.
	 * exceptIdOrNull = 선정한 지원서 (직접 배차는 null → 0L: 지원서 번호는 IDENTITY 라 1부터, 0 은 어떤 행과도 안 같음)
	 */
	List<ShipmentApplication> autoReject(Shipment row, Long exceptIdOrNull, User reviewer, LocalDateTime now) {
		long exceptId = exceptIdOrNull == null ? 0L : exceptIdOrNull;
		List<ShipmentApplication> others;
		if (row.getGroupId() == null || shipmentRepository.hasDistinctPlans(row.getGroupId())) {
			others = applicationRepository.findOtherPendingForUpdate(row.getShipmentId(), exceptId);
		} else {
			entityManager.flush(); // 방금 ASSIGNED 로 바꾼 이 행이 "남은 행" 조회에 보이게
			if (shipmentRepository.findOpenIdInGroup(row.getGroupId(), now) != null) {
				return List.of();
			}
			others = applicationRepository.findOtherPendingInGroupForUpdate(row.getGroupId(), exceptId);
		}
		others.forEach(a -> a.reject(AUTO_REJECT, reviewer, now));
		return others;
	}

	/** 조건 검사 실패는 화주에게 400 + 같은 메시지 (기사용 403 "인증 전" 을 그대로 넘기지 않음) */
	Vehicle eligible(Driver lockedDriver, Shipment lockedShipment, Long vehicleIdOrNull) {
        return eligible(lockedDriver,lockedShipment,vehicleIdOrNull,null);
    }
    Vehicle eligible(Driver lockedDriver, Shipment lockedShipment, Long vehicleIdOrNull,
            com.bootcamp.backend.assignment.entity.VehicleUsageType usage) {
		try {
			return eligibilityService.assertEligible(lockedDriver, lockedShipment, vehicleIdOrNull,usage);
		} catch (BusinessException e) {
			throw BusinessException.badRequest(e.getMessage());
		}
	}

	void notifyRejected(ShipmentApplication a, String reason) {
		Shipment s = a.getShipment();
		notificationService.send(a.getDriver().getUser().getUserId(), NotificationType.APPLICATION_REJECTED,
				"지원이 거절되었습니다",
				"[" + ApplicationServiceImpl.displayTitle(s) + "] 지원이 거절되었습니다. 사유: " + reason,
				s.getShipmentId());
	}
}
