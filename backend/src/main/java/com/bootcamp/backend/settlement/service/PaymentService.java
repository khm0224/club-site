package com.bootcamp.backend.settlement.service;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;

import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.notification.entity.NotificationType;
import com.bootcamp.backend.notification.service.NotificationService;
import com.bootcamp.backend.request.entity.PaymentMethod;
import com.bootcamp.backend.request.entity.PaymentStatus;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.request.repository.ShipmentRepository;
import com.bootcamp.backend.settlement.dto.AdminPaymentItem;
import com.bootcamp.backend.settlement.dto.PublicPaymentResponse;

/**
 * 수금 (fee 브랜치). 화주(착불이면 받는 회사)가 플랫폼에 낸 돈을 관리자가 확인.
 * - 선불: 입금 확인하면 그때부터 기사 모집 (묶음은 한 번에). 화주에게 알림
 * - 후불 · 착불: 입금 확인해야 기사 정산을 지급할 수 있음 (SettlementServiceImpl.pay)
 * - 착불 청구 링크: 토큰으로만 읽기 (로그인 없음)
 */
@Service
@Transactional
public class PaymentService {

	private final ShipmentRepository shipmentRepository;
	private final NotificationService notificationService;
	private final Clock clock;
	public PaymentService(ShipmentRepository shipmentRepository, NotificationService notificationService, Clock clock) {
		this.shipmentRepository = shipmentRepository;
		this.notificationService = notificationService;
		this.clock = clock;
	}

	@Transactional(readOnly = true)
	public PageResponse<AdminPaymentItem> list(String status, String method, int page, int size) {
		PaymentStatus st = "PAID".equalsIgnoreCase(status) ? PaymentStatus.PAID : PaymentStatus.WAITING;
		PageRequest pr = PageRequest.of(Math.max(page, 1) - 1, Math.clamp(size, 1, 50));
		PaymentMethod m = method == null || method.isBlank() ? null : PaymentMethod.valueOf(method.trim().toUpperCase());
		return PageResponse.of(m == null ? shipmentRepository.findByPaymentStatusForAdmin(st, pr)
				: shipmentRepository.findByPaymentStatusAndMethodForAdmin(st, m, pr), AdminPaymentItem::from);
	}

	@Transactional(readOnly = true)
	public long countWaiting() {
		return shipmentRepository.countWaitingPayments();
	}

	/** 입금 확인. 선불 묶음이면 같은 묶음 행을 모두 */
	public AdminPaymentItem confirm(Long shipmentId) {
		Shipment s = shipmentRepository.findPaymentForUpdate(shipmentId)
				.orElseThrow(() -> BusinessException.notFound("요청을 찾을 수 없습니다."));
		if (s.getStatus() == ShipmentStatus.CANCELLED) {
			throw BusinessException.conflict("취소된 요청은 입금 확인할 수 없습니다.");
		}
		if (s.getPaymentStatus() == null) {
			throw BusinessException.conflict("아직 청구 전입니다. (" + s.getPaymentMethod().getLabel() + ")");
		}
		if (s.getPaymentStatus() == PaymentStatus.PAID) {
			return AdminPaymentItem.from(s);
		}
		LocalDateTime now = LocalDateTime.now(clock);
		boolean prepaid = s.getPaymentMethod() == PaymentMethod.PREPAID;
		List<Shipment> rows = prepaid && s.getGroupId() != null ? shipmentRepository.findGroupForUpdate(s.getGroupId())
				: List.of(s);
		rows.stream().filter(r -> r.getPaymentStatus() == PaymentStatus.WAITING).forEach(r -> r.markPaid(now));
		String title = AdminPaymentItem.from(s).title();
		if (prepaid) {
			notificationService.send(s.getSenderUser().getUserId(), NotificationType.SHIPMENT_STATUS_CHANGED,
					"선불 입금이 확인됐어요", "「" + title + "」 입금을 확인했어요. 지금부터 기사님 모집을 시작해요.", s.getShipmentId());
		} else {
			notificationService.send(s.getSenderUser().getUserId(), NotificationType.SHIPMENT_STATUS_CHANGED,
					"운송비 입금이 확인됐어요", "「" + title + "」 운송비 입금을 확인했어요.", s.getShipmentId());
		}
		return AdminPaymentItem.from(s);
	}

	@Transactional(readOnly = true)
	public PublicPaymentResponse publicView(String token) {
		if (token == null || !token.matches("[0-9a-f]{32}")) {
			throw BusinessException.notFound("청구서를 찾을 수 없습니다.");
		}
		Shipment s = shipmentRepository.findByPaymentToken(token)
				.orElseThrow(() -> BusinessException.notFound("청구서를 찾을 수 없습니다."));
		return PublicPaymentResponse.of(s, com.bootcamp.backend.common.policy.PaymentAccount.bank(),
				com.bootcamp.backend.common.policy.PaymentAccount.account(),
				com.bootcamp.backend.common.policy.PaymentAccount.holder());
	}
}
