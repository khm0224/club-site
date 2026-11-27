package com.bootcamp.backend.settlement.service;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.notification.entity.NotificationType;
import com.bootcamp.backend.notification.service.NotificationService;
import com.bootcamp.backend.settlement.dto.SettlementResponse;
import com.bootcamp.backend.settlement.dto.SettlementSummaryResponse;
import com.bootcamp.backend.settlement.entity.Settlement;
import com.bootcamp.backend.settlement.entity.SettlementStatus;
import com.bootcamp.backend.settlement.repository.SettlementRepository;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.repository.DriverRepository;

/**
 * P6-1 정산.
 * - 생성: 화주 완료 확인(TripServiceImpl.confirm)과 같은 트랜잭션. 배차당 1건 (settlements.shipment_assignment_id UNIQUE)
 * - 수수료율: app.settlement.commission-rate (기본 0.10 = 10%). 정산마다 그 시점 값을 저장해서 나중에 바꿔도 지난 정산은 그대로
 *   (국내 화물 중개는 공개된 표준 수수료율이 없어 10%로 시작, 2차_내용 10번 표 11)
 * - 상태: PENDING → CONFIRMED → PAID / ON_HOLD(사유) / CANCELLED(사유). 확정 뒤 금액 수정 불가
 * - 지급하면 기사에게 SETTLEMENT_PAID 알림
 */
@Service
@Transactional
public class SettlementServiceImpl implements SettlementService {

	private static final String NOT_FOUND = "정산을 찾을 수 없습니다.";

	private final SettlementRepository settlementRepository;
	private final DriverRepository driverRepository;
	private final NotificationService notificationService;
	private final Clock clock;
	private final BigDecimal commissionRate;

	public SettlementServiceImpl(SettlementRepository settlementRepository, DriverRepository driverRepository,
			NotificationService notificationService, Clock clock,
			@Value("${app.settlement.commission-rate:0.10}") BigDecimal commissionRate) {
		if (commissionRate.signum() < 0 || commissionRate.compareTo(BigDecimal.ONE) > 0) {
			throw new IllegalStateException("app.settlement.commission-rate 는 0 ~ 1 사이여야 합니다: " + commissionRate);
		}
		this.settlementRepository = settlementRepository;
		this.driverRepository = driverRepository;
		this.notificationService = notificationService;
		this.clock = clock;
		this.commissionRate = commissionRate;
	}

	@Override
	public void createFor(ShipmentAssignment assignment) {
		if (settlementRepository.existsByShipmentAssignment_ShipmentAssignmentId(assignment.getShipmentAssignmentId())) {
			return;
		}
		settlementRepository.save(Settlement.pending(assignment, commissionRate));
	}

	@Override
	@Transactional(readOnly = true)
	public PageResponse<SettlementResponse> getMine(Long userId, int page, int size) {
		Driver driver = driverRepository.findByUser_UserId(userId)
				.orElseThrow(() -> BusinessException.forbidden("기사 회원만 이용할 수 있습니다."));
		return PageResponse.of(settlementRepository.findByDriver_DriverId(driver.getDriverId(), pageable(page, size)),
				st -> SettlementResponse.from(st).forDriver());
	}

	@Override
	@Transactional(readOnly = true)
	public SettlementSummaryResponse getMySummary(Long userId) {
		Driver driver = driverRepository.findByUser_UserId(userId)
				.orElseThrow(() -> BusinessException.forbidden("기사 회원만 이용할 수 있습니다."));
		return SettlementSummaryResponse.of(settlementRepository.sumByStatus(driver.getDriverId()));
	}

	@Override
	@Transactional(readOnly = true)
	public PageResponse<SettlementResponse> getAll(String status, int page, int size) {
		return PageResponse.of(settlementRepository.findByStatusIn(statuses(status), pageable(page, size)),
				SettlementResponse::from);
	}

	@Override
	public SettlementResponse changeFare(Long settlementId, BigDecimal fareAmount) {
		Settlement st = lock(settlementId);
		st.changeFare(fareAmount);
		return SettlementResponse.from(st);
	}

	@Override
	public SettlementResponse confirm(Long settlementId) {
		Settlement st = lock(settlementId);
		st.confirm(LocalDateTime.now(clock));
		return SettlementResponse.from(st);
	}

	@Override
	public SettlementResponse pay(Long settlementId) {
		Settlement st = lock(settlementId);
		// fee 브랜치: 화주(착불이면 받는 회사) 입금을 먼저 확인해야 기사에게 지급
		if (st.getShipment().getPaymentStatus() != com.bootcamp.backend.request.entity.PaymentStatus.PAID) {
			throw BusinessException.conflict("운송비 입금을 먼저 확인해 주세요. ("
					+ st.getShipment().getPaymentMethod().getLabel() + " · 수금 메뉴에서 입금 확인)");
		}
		st.pay(LocalDateTime.now(clock));
		notificationService.send(st.getDriver().getUser().getUserId(), NotificationType.SETTLEMENT_PAID,
				"정산금이 지급되었습니다",
				String.format("운송번호 %d 정산금 %,d원이 지급되었습니다.", st.getShipment().getShipmentId(),
						st.getDriverPayoutAmount().longValue()),
				st.getShipment().getShipmentId());
		return SettlementResponse.from(st);
	}

	@Override
	public SettlementResponse hold(Long settlementId, String reason) {
		Settlement st = lock(settlementId);
		st.hold(reason);
		return SettlementResponse.from(st);
	}

	@Override
	public SettlementResponse cancel(Long settlementId, String reason) {
		Settlement st = lock(settlementId);
		st.cancel(reason);
		return SettlementResponse.from(st);
	}

	private Settlement lock(Long settlementId) {
		return settlementRepository.findByIdForUpdate(settlementId)
				.orElseThrow(() -> BusinessException.notFound(NOT_FOUND));
	}

	private static Pageable pageable(int page, int size) {
		return PageRequest.of(Math.max(page, 1) - 1, Math.clamp(size, 1, 50), Sort.by("settlementId").descending());
	}

	/** "PENDING,CONFIRMED" → 그 상태들, 비우면 전체. 모르는 값은 400 */
	private static Set<SettlementStatus> statuses(String raw) {
		if (raw == null || raw.isBlank()) {
			return EnumSet.allOf(SettlementStatus.class);
		}
		try {
			return Arrays.stream(raw.split(",")).map(String::trim).filter(v -> !v.isEmpty())
					.map(v -> SettlementStatus.valueOf(v.toUpperCase()))
					.collect(Collectors.toCollection(() -> EnumSet.noneOf(SettlementStatus.class)));
		} catch (IllegalArgumentException e) {
			throw BusinessException.badRequest("정산 상태 값이 올바르지 않습니다: " + raw);
		}
	}
}
