package com.bootcamp.backend.report.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.notification.entity.NotificationType;
import com.bootcamp.backend.notification.service.NotificationService;
import com.bootcamp.backend.report.dto.ReportItem;
import com.bootcamp.backend.report.dto.ReportRequest;
import com.bootcamp.backend.report.entity.Report;
import com.bootcamp.backend.report.repository.ReportRepository;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.user.entity.User;

import lombok.RequiredArgsConstructor;

/**
 * 3차 C1 ① 신고 접수 (01_추가기능 C1, 02_보안 SD4).
 * - 누가: 그 운송의 화주(요청을 보낸 사람) 또는 배차된 기사. 아니면 404 (그 운송이 있는지도 알리지 않음)
 * - 누구를: 서버가 배차의 상대방으로 정함 (화면이 보낸 회원 번호는 받지 않음)
 * - 언제: 기사가 수락한 뒤부터, 운송이 끝난(완료 확인 · 취소) 뒤 7일까지 (제안값, 회의 질문)
 * - 몇 번: 같은 배차에 한 사람이 1번 (DB ux_report_once), 하루 app.report.daily-limit 건 (DB 로 셈)
 * - 글: 앞뒤 공백을 뺀 10~1,000자
 * 접수 알림은 신고한 사람에게만. 접수 사실은 처리 전에 상대에게 알리지 않음.
 */
@Service
@Transactional
@RequiredArgsConstructor
public class ReportServiceImpl implements ReportService {

	static final int MIN_LENGTH = 10;
	static final int MAX_LENGTH = 1000;
	/** 운송이 끝난 뒤 신고할 수 있는 기간 (제안값) */
	static final int WINDOW_DAYS = 7;
	private static final int MY_LIST_SIZE = 50;

	static final String NOT_FOUND = "신고할 운송을 찾을 수 없습니다.";
	static final String ALREADY = "이 운송은 이미 신고했습니다.";

	private final ReportRepository reportRepository;
	private final ShipmentAssignmentRepository assignmentRepository;
	private final NotificationService notificationService;
	private final Clock clock;

	/** 한 사람이 하루(서울 시각 0시부터)에 낼 수 있는 신고 수. application.properties app.report.daily-limit */
	@Value("${app.report.daily-limit}")
	private int dailyLimit;

	@Override
	public ReportItem create(Long userId, ReportRequest request) {
		String description = request.description().trim();
		if (description.length() < MIN_LENGTH || description.length() > MAX_LENGTH) {
			throw BusinessException.badRequest(
					"신고 내용은 " + MIN_LENGTH + "자 이상 " + String.format("%,d", MAX_LENGTH) + "자 이하로 적어 주세요.");
		}

		ShipmentAssignment a = assignmentRepository.findWithAllByShipmentAssignmentId(request.shipmentAssignmentId())
				.orElseThrow(() -> BusinessException.notFound(NOT_FOUND));
		Shipment shipment = a.getShipment();
		User driverUser = a.getDriver().getUser();
		User senderUser = shipment.getSenderUser();

		// 당사자 확인 + 상대 정하기: 기사면 화주를, 화주면 기사를 신고. 당사자가 아니면 404
		User reporter;
		User reported;
		if (a.isDrivenBy(userId)) {
			reporter = driverUser;
			reported = senderUser;
		} else if (shipment.isOwnedBy(userId)) {
			reporter = senderUser;
			reported = driverUser;
		} else {
			throw BusinessException.notFound(NOT_FOUND);
		}
		if (reporter.getUserId().equals(reported.getUserId())) {
			throw BusinessException.badRequest("자기 자신은 신고할 수 없습니다.");
		}

		LocalDateTime now = LocalDateTime.now(clock);
		requireWithinPeriod(a, now);

		if (reportRepository.existsByReporterUser_UserIdAndShipmentAssignment_ShipmentAssignmentId(userId,
				a.getShipmentAssignmentId())) {
			throw BusinessException.conflict(ALREADY);
		}
		LocalDateTime startOfToday = LocalDate.now(clock).atStartOfDay();
		if (reportRepository.countByReporterUser_UserIdAndCreatedAtGreaterThanEqual(userId, startOfToday) >= dailyLimit) {
			throw new BusinessException(HttpStatus.TOO_MANY_REQUESTS,
					"하루에 낼 수 있는 신고는 " + dailyLimit + "건입니다. 내일 다시 신고해 주세요.");
		}

		Report saved;
		try {
			saved = reportRepository.saveAndFlush(
					Report.received(a, reporter, reported, request.reasonCode(), description, now));
		} catch (DataIntegrityViolationException e) {
			// 같은 배차를 동시에 두 번 누른 경우 (ux_report_once)
			throw BusinessException.conflict(ALREADY);
		}
		// 신고한 사람에게만 "접수됐어요" (그 운송으로 이동). 신고당한 사람에게는 처리 전에 알리지 않음
		String title = shipment.getTitle() == null || shipment.getTitle().isBlank() ? "#" + shipment.getShipmentId()
				: shipment.getTitle();
		notificationService.send(userId, NotificationType.NOTICE, "신고가 접수됐어요",
				"「" + title + "」 운송에 대한 신고가 접수됐어요. 검토가 끝나면 알려 드릴게요.", shipment.getShipmentId());
		return ReportItem.from(saved);
	}

	@Override
	@Transactional(readOnly = true)
	public List<ReportItem> mine(Long userId) {
		return reportRepository.findMine(userId, PageRequest.of(0, MY_LIST_SIZE)).stream().map(ReportItem::from)
				.toList();
	}

	/**
	 * 기사가 수락한 뒤(acceptedAt 있음)부터. 끝난 배차(완료 확인 · 취소)는 끝난 시각 + 7일까지.
	 * 수락한 뒤 기사가 취소한 배차도 신고할 수 있음 (약속을 어긴 경우). 수락 전 · 거절된 배차는 신고할 운송이 아님
	 */
	private static void requireWithinPeriod(ShipmentAssignment a, LocalDateTime now) {
		if (a.getAcceptedAt() == null) {
			throw BusinessException.conflict("기사가 배차를 수락한 뒤부터 신고할 수 있습니다.");
		}
		if (a.getEndedAt() != null && now.isAfter(a.getEndedAt().plusDays(WINDOW_DAYS))) {
			throw BusinessException.conflict("신고 기간이 지났습니다. 운송이 끝난 뒤 " + WINDOW_DAYS + "일까지 신고할 수 있습니다.");
		}
	}
}
