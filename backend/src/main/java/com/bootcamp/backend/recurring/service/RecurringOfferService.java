package com.bootcamp.backend.recurring.service;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.assignment.service.EligibilityService;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.notification.entity.NotificationType;
import com.bootcamp.backend.notification.service.NotificationService;
import com.bootcamp.backend.recurring.dto.RecurringOfferResponse;
import com.bootcamp.backend.recurring.entity.RecurringOfferStatus;
import com.bootcamp.backend.recurring.entity.RecurringShipment;
import com.bootcamp.backend.recurring.entity.RecurringShipmentOffer;
import com.bootcamp.backend.recurring.repository.RecurringShipmentOfferRepository;
import com.bootcamp.backend.recurring.repository.RecurringShipmentOfferRepository.AcceptRef;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;

import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.entity.UserStatus;
import com.bootcamp.backend.user.service.UserBlockService;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * P5-4 정기 운송 우선 기사 제안 (수정_단순 5-2).
 * 자동 생성(RecurringRunCreator)이 요청을 만들 때 규칙에 우선 기사가 있으면 <b>그 회차의 첫 번째 요청(순번 1)</b>에 제안 1건을 만들고
 * 기사에게 알림(RECURRING_OFFER)을 보냄. 나머지 순번은 바로 일반 목록에 공개.
 * 제안이 걸린 동안(PENDING · 기한 전)에는 그 요청 행이 일반 공개 목록에서 빠지고(묶음은 남은 다른 행으로 보임),
 * 기사 지원(다른 기사 · 우선 기사 모두) · 화주의 선정 · 직접 배차가 막힘 (P3 서비스들이 driverBlockReason · requireNoActiveOffer 를 부름).
 * 수락은 RecurringOfferAcceptance 가 P3 배차 생성 함수(AssignmentCreator)로 배차(ACCEPTED)를 만들고 같은 트랜잭션에서 markAccepted.
 * 거절 · 기한 만료 → 제안이 닫히고 요청은 일반 목록에 공개.
 * 제안은 우선 기사가 실제로 수락할 수 있을 때만 건다(운행 가능 + 맞는 승인 차량). 아니면 제안 없이 바로 공개.
 * 정한 값(2차_내용 10번 #9): 응답 기한 = 제안한 시각 + 24시간, 단 상차 1시간 전까지. 그 기한이 30분도 안 남으면 제안 없이 바로 공개.
 */
@Slf4j
@Service
@Transactional
@RequiredArgsConstructor
public class RecurringOfferService {

	static final Duration RESPONSE_WINDOW = Duration.ofHours(24);
	static final Duration CLOSE_BEFORE_PICKUP = Duration.ofHours(1);
	static final Duration MIN_RESPONSE_TIME = Duration.ofMinutes(30);

	private final RecurringShipmentOfferRepository offerRepository;
	private final NotificationService notificationService;
	private final EligibilityService eligibilityService;
	private final UserBlockService userBlockService;

	/** 자동 생성이 요청을 만든 직후 호출 (순번 1). 우선 기사가 없거나 쓸 수 없으면 아무것도 안 함 → 바로 공개 */
	public void offerIfPreferred(RecurringShipment rule, Shipment shipment) {
		Driver driver = rule.getPreferredDriver();
		if (driver == null) {
			return;
		}
		if (driver.getUser().getStatus() != UserStatus.ACTIVE) { // 계정 상태는 정기 쪽만의 조건 (기사 인증은 아래 P3-2 검사가 봄)
			log.info("정기 배송 {} 우선 기사를 쓸 수 없어 제안 없이 공개", rule.getRecurringId());
			return;
		}
		// 화주와 우선 기사 사이에 차단(어느 쪽이든)이 있으면 제안을 보내지 않음 (REPORT 20): 주소 · 운임이 담긴 알림이 가지 않게.
		// 요청은 차단 필터가 걸린 일반 목록으로 공개되므로 그 기사에게는 보이지 않음
		if (userBlockService.isBlockedBetween(shipment.getSenderUser().getUserId(), driver.getUser().getUserId())) {
			log.info("정기 배송 {} 화주와 우선 기사가 차단 관계라 제안 없이 공개", rule.getRecurringId());
			return;
		}
		// 우선 기사가 실제로 수락할 수 있을 때만 제안 (못 하는데 제안을 걸면 다른 기사에게도 최대 24시간 숨겨짐).
		// 조건은 P3-2 수락 조건 검사(EligibilityService) 그대로: 상차 시각 · 기사 인증 · 배차 가능 · 면허 · 진행 중 3건
		// · ±3시간 일정 충돌 · 차량(승인 · 차종 대체 · 톤수 · 리프트 · 이중 배차). 수락할 때도 같은 검사를 다시 함
		String blocked = eligibilityService.evaluate(driver, shipment, null).blockedReason();
		if (blocked != null) {
			log.info("정기 배송 {} 우선 기사가 수락할 수 없는 상태({})라 제안 없이 공개", rule.getRecurringId(), blocked);
			return;
		}
		LocalDateTime now = LocalDateTime.now();
		LocalDateTime expiresAt = earlier(now.plus(RESPONSE_WINDOW), shipment.getPickupAt().minus(CLOSE_BEFORE_PICKUP));
		if (Duration.between(now, expiresAt).compareTo(MIN_RESPONSE_TIME) < 0) {
			log.info("정기 배송 {} 요청 {} 은 응답 시간이 모자라 제안 없이 공개", rule.getRecurringId(), shipment.getShipmentId());
			return;
		}
		offerRepository.save(RecurringShipmentOffer.create(shipment, driver, now, expiresAt));
		notificationService.send(driver.getUser().getUserId(), NotificationType.RECURRING_OFFER, "정기 운송 우선 제안",
				shipment.getPickupSido() + " " + shipment.getPickupSigungu() + " → " + shipment.getDeliverySido() + " "
						+ shipment.getDeliverySigungu() + " 운송(" + shipment.getPickupAt().toLocalDate() + " "
						+ shipment.getPickupAt().toLocalTime().withNano(0) + " 상차)을 먼저 제안드려요. "
						+ expiresAt.toLocalDate() + " " + expiresAt.toLocalTime().withSecond(0).withNano(0) + "까지 응답해 주세요.",
				shipment.getShipmentId());
	}

	/** 다른 기사에게 제안 중인 요청 (공개 상세 · 지원 409) */
	public static final String OFFERED_TO_OTHER = "정기 운송 우선 기사에게 먼저 제안 중인 요청입니다. 기한이 지나면 공개됩니다.";
	/** 나에게 제안 중인 요청: 지원이 아니라 제안 화면에서 수락 · 거절 */
	public static final String OFFERED_TO_YOU = "우선 제안을 받은 요청입니다. 정기 제안에서 수락 · 거절해 주세요.";
	/** 화주 쪽 선정 · 직접 배차 409 */
	public static final String WAITING_FOR_PREFERRED = "정기 운송 우선 기사의 응답을 기다리는 중입니다.";

	/**
	 * 기사 쪽(공개 상세 · 지원): 이 요청 행에 걸린 제안 때문에 지원할 수 없으면 그 사유, 아니면 null.
	 * 제안이 없거나 기한이 지났으면 null (일반 요청). 다른 기사에게 제안 중 = OFFERED_TO_OTHER, 나에게 = OFFERED_TO_YOU.
	 * 읽기만 함 (기한 지난 PENDING 은 스케줄러 · 화주 쪽 검사가 닫음) → 지원의 잠금 순서(요청 FOR SHARE → 기사)에 끼지 않음
	 */
	@Transactional(readOnly = true)
	public String driverBlockReason(Shipment shipment, Long driverUserId) {
		RecurringShipmentOffer offer = offerRepository.findPendingByShipmentId(shipment.getShipmentId()).orElse(null);
		if (offer == null || offer.isExpiredAt(LocalDateTime.now())) {
			return null;
		}
		return offer.getDriver().getUser().getUserId().equals(driverUserId) ? OFFERED_TO_YOU : OFFERED_TO_OTHER;
	}

	/**
	 * 화주 쪽(지원서 선정 · 직접 배차)이 잠근 요청 행에 배차하기 전: 제안이 걸려 있으면(PENDING · 기한 전) 누구에게 배차하든 409.
	 * 기한이 지난 PENDING 제안은 여기서 EXPIRED 로 닫고 통과 (요청 행을 잠근 뒤라 제안 수락과 엇갈리지 않음)
	 */
	public void requireNoActiveOffer(Shipment lockedShipment) {
		RecurringShipmentOffer offer = offerRepository.findPendingByShipmentId(lockedShipment.getShipmentId())
				.orElse(null);
		if (offer == null) {
			return;
		}
		LocalDateTime now = LocalDateTime.now();
		if (offer.isExpiredAt(now)) {
			offer.expire(now);
			return;
		}
		throw BusinessException.conflict(WAITING_FOR_PREFERRED);
	}

	/** 수락으로 배차가 만들어진 뒤: 제안을 ACCEPTED 로 (응답 시각은 기한 안이어야 함, chk_offer_response) */
	public void markAccepted(RecurringShipmentOffer offer, ShipmentAssignment assignment) {
		offer.accept(assignment, withinDeadline(offer, LocalDateTime.now()));
	}

	@Transactional(readOnly = true)
	public List<RecurringOfferResponse> myOffers(Long userId) {
		return offerRepository.findMyOpen(userId, LocalDateTime.now()).stream().map(RecurringOfferResponse::from).toList();
	}

	/**
	 * 제안 수락 · 거절 전 공통 확인: 내 제안이고 아직 대기 중이며 기한 전인지. 제안을 잠그고 돌려줌.
	 * 수락(RecurringOfferAcceptance)은 요청 행(묶음 기준 행 → 그 행)을 먼저 잠근 뒤 이걸 부름 → 요청 → 제안 순서
	 */
	public RecurringShipmentOffer requireMyOpenOffer(Long userId, Long offerId) {
		return checkOpen(userId, offerRepository.findByIdForUpdate(offerId)
				.orElseThrow(() -> BusinessException.notFound("제안을 찾을 수 없습니다.")));
	}

	/** 수락이 잠그기 전에 쓰는 값 조회: 없는 제안 404, 남의 제안 403 (requireMyOpenOffer 와 같은 메시지) */
	public AcceptRef requireMyOfferRef(Long userId, Long offerId) {
		AcceptRef ref = offerRepository.findAcceptRef(offerId)
				.orElseThrow(() -> BusinessException.notFound("제안을 찾을 수 없습니다."));
		if (!ref.getDriverUserId().equals(userId)) {
			throw BusinessException.forbidden("내게 온 제안만 응답할 수 있습니다.");
		}
		return ref;
	}

	private RecurringShipmentOffer checkOpen(Long userId, RecurringShipmentOffer offer) {
		if (!offer.getDriver().getUser().getUserId().equals(userId)) {
			throw BusinessException.forbidden("내게 온 제안만 응답할 수 있습니다.");
		}
		if (!offer.isPending()) {
			throw BusinessException.conflict("이미 처리된 제안입니다.");
		}
		if (offer.isExpiredAt(LocalDateTime.now())) {
			throw BusinessException.conflict("응답 기한이 지난 제안입니다.");
		}
		if (offer.getShipment().getStatus() != ShipmentStatus.REQUESTED) {
			throw BusinessException.conflict("취소되었거나 이미 처리된 요청입니다.");
		}
		return offer;
	}

	/**
	 * 요청이 취소되면(화주 취소 · 날짜 예외로 그날 취소) 걸려 있던 제안을 CANCELLED 로 닫음.
	 * 안 닫으면 기사의 제안 목록에 취소된 요청이 남고 수락하면 엉뚱한 안내가 나감. 제안이 없으면 아무것도 안 함. 취소하는 쪽 트랜잭션에 함께 들어감
	 */
	public void cancelPendingFor(Long shipmentId) {
		offerRepository.findPendingByShipmentId(shipmentId).ifPresent(o -> o.cancel(LocalDateTime.now()));
	}

	/** 거절: 제안이 닫히고 요청은 일반 목록에 공개됨 */
	public void reject(Long userId, Long offerId) {
		RecurringShipmentOffer offer = requireMyOpenOffer(userId, offerId);
		offer.reject(withinDeadline(offer, LocalDateTime.now()));
	}

	/** 기한이 지났는데 아직 PENDING 인 제안을 EXPIRED 로 닫음 (새벽 · 주기 스케줄러). 닫힌 건수를 돌려줌 */
	public int expireDue() {
		LocalDateTime now = LocalDateTime.now();
		List<RecurringShipmentOffer> due = offerRepository
				.findByStatusAndExpiresAtLessThanEqual(RecurringOfferStatus.PENDING, now);
		due.forEach(o -> o.expire(now));
		if (!due.isEmpty()) {
			log.info("정기 운송 제안 {}건 기한 만료", due.size());
		}
		return due.size();
	}

	/** 응답 시각이 기한을 넘지 않게 (확인 직후 경계를 지나는 경우 대비) */
	private static LocalDateTime withinDeadline(RecurringShipmentOffer offer, LocalDateTime now) {
		return now.isAfter(offer.getExpiresAt()) ? offer.getExpiresAt() : now;
	}

	private static LocalDateTime earlier(LocalDateTime a, LocalDateTime b) {
		return a.isBefore(b) ? a : b;
	}
}
