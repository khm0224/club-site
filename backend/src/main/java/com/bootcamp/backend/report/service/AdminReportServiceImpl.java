package com.bootcamp.backend.report.service;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Arrays;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.assignment.entity.ShipmentStopExecution;
import com.bootcamp.backend.assignment.entity.VisitRole;
import com.bootcamp.backend.assignment.repository.ShipmentStopExecutionRepository;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.notification.entity.NotificationType;
import com.bootcamp.backend.notification.service.NotificationService;
import com.bootcamp.backend.rating.repository.RatingRepository;
import com.bootcamp.backend.report.dto.AdminReportDetail;
import com.bootcamp.backend.report.dto.AdminReportDetail.AssignmentInfo;
import com.bootcamp.backend.report.dto.AdminReportDetail.Party;
import com.bootcamp.backend.report.dto.AdminReportDetail.ShipmentInfo;
import com.bootcamp.backend.report.dto.AdminReportDetail.VisitLine;
import com.bootcamp.backend.report.dto.AdminReportListItem;
import com.bootcamp.backend.report.dto.AdminSanctionItem;
import com.bootcamp.backend.report.dto.DirectSanctionRequest;
import com.bootcamp.backend.report.dto.ReportSanctionRequest;
import com.bootcamp.backend.report.entity.Report;
import com.bootcamp.backend.report.entity.ReportStatus;
import com.bootcamp.backend.report.entity.SanctionType;
import com.bootcamp.backend.report.entity.UserSanction;
import com.bootcamp.backend.report.repository.ReportRepository;
import com.bootcamp.backend.report.repository.UserSanctionRepository;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.entity.UserStatus;
import com.bootcamp.backend.user.repository.UserRepository;
import com.bootcamp.backend.user.service.OpenWorkService;

import lombok.RequiredArgsConstructor;

/**
 * 3차 C1 ② 관리자 신고 처리 (01_추가기능 C1 ④ · ⑨, 02_보안 SD3 ③ · SD5).
 * - 신고를 바꾸는 작업(검토 시작 · 기각 · 제재)은 실행 직전에 DB 에서 관리자 표시를 한 번 더 읽음.
 *   관리자 판정이 토큰의 역할 글자(2시간 유효)라서, 관리자 표시를 내린 뒤에도 옛 토큰으로 남의 계정을 못 바꾸게 (SD3 ③). 조회는 토큰만 봄.
 * - 같은 신고를 두 관리자가 동시에 처리하지 못하게 신고 행을 잠금.
 * - 처리자 · 시각 · 사유를 꼭 저장 (신고 · 제재 줄은 지우거나 고치지 않음).
 * - 관리자는 제재할 수 없음 (자기 자신 · 다른 관리자). 경고 · 일시 정지(1~90일) · 영구 정지(진행 중 운송이 없을 때만)를 줌.
 * - 알림(NOTICE): 신고한 사람에게 "검토가 끝났어요"(상대가 받은 제재 내용은 안 알림), 제재 받은 사람에게 종류 · 사유 (신고한 사람 · 신고 글은 안 넣음).
 *   접수 사실은 처리 전에 상대에게 알리지 않음.
 */
@Service
@Transactional
@RequiredArgsConstructor
public class AdminReportServiceImpl implements AdminReportService {

	private static final int MAX_PAGE_SIZE = 100;
	/** 일시 정지 기간 범위 (제안값, 02 SD3 ③ "기간 상한") */
	static final int MIN_SUSPENSION_DAYS = 1;
	static final int MAX_SUSPENSION_DAYS = 90;
	private static final DateTimeFormatter END_FORMAT = DateTimeFormatter.ofPattern("M월 d일 HH:mm");
	private static final String NOT_FOUND = "신고를 찾을 수 없습니다.";

	private final ReportRepository reportRepository;
	private final UserSanctionRepository sanctionRepository;
	private final AdminGuard adminGuard;
	private final OpenWorkService openWorkService;
	private final UserRepository userRepository;
	private final RatingRepository ratingRepository;
	private final ShipmentStopExecutionRepository executionRepository;
	private final NotificationService notificationService;
	private final Clock clock;

	@Override
	@Transactional(readOnly = true)
	public PageResponse<AdminReportListItem> list(String status, int page, int size) {
		PageRequest pageable = PageRequest.of(Math.max(page, 1) - 1, Math.min(Math.max(size, 1), MAX_PAGE_SIZE),
				Sort.by(Sort.Direction.ASC, "createdAt", "reportId"));
		Set<ReportStatus> statuses = parseStatuses(status);
		Page<Report> result = statuses.isEmpty() ? reportRepository.findAll(pageable)
				: reportRepository.findByStatusIn(statuses, pageable);
		return PageResponse.of(result, AdminReportListItem::from);
	}

	@Override
	@Transactional(readOnly = true)
	public AdminReportDetail detail(Long reportId) {
		return toDetail(reportRepository.findById(reportId).orElseThrow(() -> BusinessException.notFound(NOT_FOUND)));
	}

	@Override
	public AdminReportDetail startReview(Long adminUserId, Long reportId) {
		adminGuard.requireAdmin(adminUserId);
		Report r = lock(reportId);
		r.startReview();
		return toDetail(r);
	}

	@Override
	public AdminReportDetail dismiss(Long adminUserId, Long reportId, String memo) {
		User admin = adminGuard.requireAdmin(adminUserId);
		Report r = lock(reportId);
		r.dismiss(admin, memo, now());
		notifyReporter(r, "신고를 검토했지만 이번에는 조치하지 않았어요.");
		return toDetail(r);
	}

	@Override
	public AdminReportDetail sanction(Long adminUserId, Long reportId, ReportSanctionRequest request) {
		User admin = adminGuard.requireAdmin(adminUserId);
		SanctionType type = request.sanctionType();
		Integer days = request.days();
		validateDays(type, days);
		Report r = lock(reportId);
		User target = r.getReportedUser();
		if (target.isPlatformAdmin() || target.getUserId().equals(adminUserId)) {
			throw BusinessException.badRequest("관리자는 제재할 수 없습니다.");
		}

		if (type == SanctionType.BAN) {
			requireCanBan(target);
		}

		LocalDateTime now = now();
		r.actionTaken(admin, request.memo(), now); // 이미 처리한 신고면 여기서 409 (제재 줄이 먼저 생기지 않게 앞에서)
		applySanction(admin, target, r, type, days, request.reason().trim(), now);
		notifyReporter(r, "신고를 검토해 필요한 조치를 했어요. 조치 내용은 상대방 정보 보호를 위해 알려 드리지 않아요.");
		return toDetail(r);
	}

	@Override
	public AdminSanctionItem sanctionUser(Long adminUserId, DirectSanctionRequest request) {
		User admin = adminGuard.requireAdmin(adminUserId);
		SanctionType type = request.sanctionType();
		validateDays(type, request.days());
		User target = userRepository.findByEmailIgnoreCase(request.email().trim())
			.orElseThrow(() -> BusinessException.notFound("해당 이메일의 회원을 찾을 수 없습니다."));
		if (target.isPlatformAdmin() || target.getUserId().equals(adminUserId)) {
			throw BusinessException.badRequest("관리자는 제재할 수 없습니다.");
		}
		if (target.getStatus() != UserStatus.ACTIVE) {
			throw BusinessException.conflict("이미 이용할 수 없는 계정입니다.");
		}
		if (type == SanctionType.BAN) {
			requireCanBan(target);
		}
		LocalDateTime now = now();
		return AdminSanctionItem.from(applySanction(admin, target, null, type, request.days(), request.reason().trim(), now), now);
	}

	// ===== 내부 =====

	/** 일시 정지는 1~90일 필수, 그 밖의 종류는 기간 없음 */
	private static void validateDays(SanctionType type, Integer days) {
		if (type == SanctionType.SUSPENSION && (days == null || days < MIN_SUSPENSION_DAYS || days > MAX_SUSPENSION_DAYS)) {
			throw BusinessException.badRequest("정지 기간(days)을 " + MIN_SUSPENSION_DAYS + "~" + MAX_SUSPENSION_DAYS + "일 사이로 정해 주세요.");
		}
		if (type != SanctionType.SUSPENSION && days != null) {
			throw BusinessException.badRequest(type.getLabel() + "에는 기간을 정할 수 없습니다.");
		}
	}

	/**
	 * 제재 줄 저장 + 영구 정지 처리 + 받은 사람 알림 (신고 제재와 직접 제재가 같이 씀. 검증은 부르는 쪽).
	 * report 가 null 이면 신고 없이 준 제재
	 */
	private UserSanction applySanction(User admin, User target, Report report, SanctionType type, Integer days, String reason, LocalDateTime now) {
		UserSanction saved = sanctionRepository.save(switch (type) {
		case WARNING -> UserSanction.warning(target, report, reason, admin, now);
		case SUSPENSION -> UserSanction.suspension(target, report, reason, admin, now, days);
		case BAN -> UserSanction.ban(target, report, reason, admin, now);
		});
		if (type == SanctionType.BAN) {
			// 로그인 · 이미 받은 토큰을 막고(탈퇴와 같은 정리 + 토큰 무효), 받아 둔 지원서 · 정기 규칙 · 제안을 정리
			target.ban();
			openWorkService.closeOpenItems(target.getUserId());
		}
		notificationService.send(target.getUserId(), NotificationType.NOTICE, noticeTitle(type), sanctionNotice(saved, reason), null);
		return saved;
	}

	private Report lock(Long reportId) {
		return reportRepository.findByIdForUpdate(reportId).orElseThrow(() -> BusinessException.notFound(NOT_FOUND));
	}

	private LocalDateTime now() {
		return LocalDateTime.now(clock);
	}

	/** 신고한 사람에게 "검토가 끝났어요" (그 운송으로 이동). 신고 글 · 상대가 받은 제재는 넣지 않음 */
	private void notifyReporter(Report r, String outcome) {
		notificationService.send(r.getReporterUser().getUserId(), NotificationType.NOTICE, "신고 검토가 끝났어요",
				"「" + titleOf(r.getShipment()) + "」 운송에 대해 접수하신 신고의 검토가 끝났어요. " + outcome,
				r.getShipment().getShipmentId());
	}

	/**
	 * 영구 정지는 진행 중인 운송이 없을 때만 (탈퇴와 같은 조건, 02 SD3 ①). 진행 중이면 먼저 일시 정지로 새 일을 막고 운송이 끝난 뒤 영구 정지.
	 * 이미 정지 · 탈퇴한 계정도 안 됨
	 */
	private void requireCanBan(User target) {
		if (target.getStatus() != UserStatus.ACTIVE) {
			throw BusinessException.conflict("이미 이용할 수 없는 계정입니다.");
		}
		OpenWorkService.Blocker blocker = openWorkService.blocker(target.getUserId());
		// 막고 있는 것의 번호 · 상태를 같이 알려 줌 (목록 화면에서 안 보이는 요청도 찾을 수 있게)
		String which = " (막고 있는 것: " + openWorkService.describeBlocker(target.getUserId(), blocker) + ")";
		switch (blocker) {
		case REQUESTER -> throw BusinessException.conflict(
				"진행 중인 운송 요청이 있어 영구 정지할 수 없습니다. 먼저 일시 정지로 새 일을 막고, 요청이 끝나거나 취소된 뒤 다시 시도해 주세요." + which);
		case DRIVER -> throw BusinessException.conflict(
				"진행 중인 운송이 있어 영구 정지할 수 없습니다. 먼저 일시 정지로 새 일을 막고, 운송이 끝난 뒤 다시 시도해 주세요." + which);
		case NONE -> {
		}
		}
	}

	private static String noticeTitle(SanctionType type) {
		return switch (type) {
		case WARNING -> "경고를 받았어요";
		case SUSPENSION -> "일시 정지됐어요";
		case BAN -> "영구 정지됐어요";
		};
	}

	/** 제재 받은 사람에게 가는 알림 글: 종류 · 사유 (· 기간). 신고한 사람 · 신고 글은 넣지 않음 */
	private static String sanctionNotice(UserSanction s, String reason) {
		if (s.getSanctionType() == SanctionType.WARNING) {
			return "종류: 경고\n사유: " + reason
					+ "\n경고는 기록에 남고 이용에는 바로 영향이 없어요. 같은 일이 반복되면 일시 정지나 영구 정지가 될 수 있어요.";
		}
		if (s.getSanctionType() == SanctionType.BAN) {
			return "종류: 영구 정지\n사유: " + reason + "\n이 계정으로는 더 이상 로그인할 수 없어요.";
		}
		return "종류: 일시 정지\n사유: " + reason + "\n기간: " + s.getEndsAt().format(END_FORMAT) + "까지\n"
				+ "정지 중에도 하던 운송과 정산은 그대로 할 수 있어요. 새 요청 등록 · 지원 · 수락만 막혀요.";
	}

	/** 알림 문구의 운송 이름: 공고 제목이 있으면 그것, 없으면 요청 번호 (「해당」 같은 빈 말이 나가지 않게) */
	private static String titleOf(Shipment s) {
		return s.getTitle() == null || s.getTitle().isBlank() ? "#" + s.getShipmentId() : s.getTitle();
	}

	private static Set<ReportStatus> parseStatuses(String status) {
		Set<ReportStatus> set = EnumSet.noneOf(ReportStatus.class);
		if (status == null || status.isBlank()) {
			return set;
		}
		try {
			Arrays.stream(status.split(",")).map(String::trim).filter(s -> !s.isEmpty())
					.forEach(s -> set.add(ReportStatus.valueOf(s.toUpperCase())));
		} catch (IllegalArgumentException e) {
			throw BusinessException.badRequest("알 수 없는 신고 상태입니다. (RECEIVED · IN_REVIEW · ACTION_TAKEN · DISMISSED)");
		}
		return set;
	}

	private AdminReportDetail toDetail(Report r) {
		ShipmentAssignment a = r.getShipmentAssignment();
		Shipment s = r.getShipment();
		AssignmentInfo assignment = new AssignmentInfo(a.getShipmentAssignmentId(), a.getStatus().getLabel(),
				a.getAcceptedAt(), a.getDepartedAt(), a.getPickedUpAt(), a.getDeliveredAt(), a.getEndedAt(),
				a.getCancellationReason());
		ShipmentInfo shipment = new ShipmentInfo(s.getShipmentId(), s.getTitle(), s.getStatus().getLabel(),
				s.getPickupAddress(), s.getDeliveryAddress());
		return new AdminReportDetail(r.getReportId(), r.getStatus(), r.getStatus().getLabel(), r.getReasonCode(),
				r.getReasonCode().getLabel(), r.getDescription(), r.getAdminMemo(),
				r.getHandledByUser() == null ? null : r.getHandledByUser().getName(), r.getHandledAt(), r.getCreatedAt(),
				party(r.getReporterUser()), party(r.getReportedUser()), shipment, assignment, visits(a, s));
	}

	private Party party(User u) {
		Long id = u.getUserId();
		RatingRepository.Summary rating = ratingRepository.summarize(id);
		Double average = rating.getAverage() == null ? null : Math.round(rating.getAverage() * 10) / 10.0;
		return new Party(id, u.getName(), u.getUserType().name(), reportRepository.countByReporterUser_UserId(id),
				reportRepository.countByReporterUser_UserIdAndStatus(id, ReportStatus.DISMISSED),
				reportRepository.countByReportedUser_UserId(id), sanctionRepository.countByUser_UserId(id),
				sanctionRepository.countByUser_UserIdAndRevokedAtIsNotNull(id), average,
				rating.getCount());
	}

	/** 지점별 운행 기록: 최초 상차지 → 경유지(순서대로) → 최종 하차지 → 복귀지 */
	private List<VisitLine> visits(ShipmentAssignment a, Shipment s) {
		return executionRepository.findByShipmentAssignment_ShipmentAssignmentId(a.getShipmentAssignmentId()).stream()
				.sorted(Comparator.comparingInt(AdminReportServiceImpl::order))
				.map(e -> new VisitLine(e.getVisitRole(), e.getVisitRole().getLabel(), addressOf(e, s), e.getArrivedAt(),
						e.getCompletedAt(), e.getReceiverName(), e.getMemo()))
				.toList();
	}

	private static int order(ShipmentStopExecution e) {
		VisitRole role = e.getVisitRole();
		int base = switch (role) {
		case PICKUP -> 0;
		case STOP -> 1000;
		case DELIVERY -> 2000;
		case RETURN -> 3000;
		};
		return role == VisitRole.STOP && e.getStop() != null && e.getStop().getSeq() != null ? base + e.getStop().getSeq()
				: base;
	}

	private static String addressOf(ShipmentStopExecution e, Shipment s) {
		return switch (e.getVisitRole()) {
		case PICKUP, RETURN -> s.getPickupAddress();
		case DELIVERY -> s.getDeliveryAddress();
		case STOP -> e.getStop() == null ? null : e.getStop().getAddress();
		};
	}
}
