package com.bootcamp.backend.report.service;

import java.time.Clock;
import java.time.LocalDateTime;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.notification.entity.NotificationType;
import com.bootcamp.backend.notification.service.NotificationService;
import com.bootcamp.backend.report.dto.AdminSanctionItem;
import com.bootcamp.backend.report.dto.AppealReplyRequest.Decision;
import com.bootcamp.backend.report.entity.SanctionType;
import com.bootcamp.backend.report.entity.UserSanction;
import com.bootcamp.backend.report.repository.UserSanctionRepository;
import com.bootcamp.backend.user.entity.User;

import lombok.RequiredArgsConstructor;

/**
 * 3차 C1 ③ 관리자 제재 목록 · 취소 (01_추가기능 C1 ⑤, 02_보안 SD5).
 * 취소는 줄을 지우지 않고 취소한 관리자 · 시각 · 사유를 남김. 실행 직전에 DB 에서 관리자 표시를 다시 확인하고 제재 행을 잠금.
 */
@Service
@Transactional
@RequiredArgsConstructor
public class AdminSanctionServiceImpl implements AdminSanctionService {

	private static final int MAX_PAGE_SIZE = 100;

	private final UserSanctionRepository sanctionRepository;
	private final AdminGuard adminGuard;
	private final NotificationService notificationService;
	private final Clock clock;

	@Override
	@Transactional(readOnly = true)
	public PageResponse<AdminSanctionItem> list(boolean activeOnly, boolean appealPending, int page, int size) {
		PageRequest pageable = PageRequest.of(Math.max(page, 1) - 1, Math.min(Math.max(size, 1), MAX_PAGE_SIZE));
		LocalDateTime now = LocalDateTime.now(clock);
		Page<UserSanction> result = appealPending ? sanctionRepository.findAppealPending(pageable)
				: activeOnly ? sanctionRepository.findActiveRecent(now, pageable)
						: sanctionRepository.findAllRecent(pageable);
		return PageResponse.of(result, s -> AdminSanctionItem.from(s, now));
	}

	@Override
	public AdminSanctionItem revoke(Long adminUserId, Long sanctionId, String reason) {
		User admin = adminGuard.requireAdmin(adminUserId);
		UserSanction s = sanctionRepository.findByIdForUpdate(sanctionId)
				.orElseThrow(() -> BusinessException.notFound("제재를 찾을 수 없습니다."));
		LocalDateTime now = LocalDateTime.now(clock);
		revokeNow(s, admin, reason, now);

		String what = s.getSanctionType() == SanctionType.WARNING ? "경고가 기록에서 취소됐어요."
				: "「" + s.getSanctionType().getLabel() + "」 제재가 취소돼 이제 정상적으로 이용할 수 있어요.";
		notificationService.send(s.getUser().getUserId(), NotificationType.NOTICE, "제재가 취소됐어요", what, null);
		return AdminSanctionItem.from(s, now);
	}

	@Override
	public AdminSanctionItem replyToAppeal(Long adminUserId, Long sanctionId, Decision decision, String reply) {
		User admin = adminGuard.requireAdmin(adminUserId);
		UserSanction s = sanctionRepository.findByIdForUpdate(sanctionId)
				.orElseThrow(() -> BusinessException.notFound("제재를 찾을 수 없습니다."));
		LocalDateTime now = LocalDateTime.now(clock);
		s.replyToAppeal(reply, now); // 이의 제기가 없거나 이미 답했으면 409 (제재가 먼저 취소되지 않게 앞에서)
		String label = s.getSanctionType().getLabel();
		String outcome;
		if (decision == Decision.REVOKE) {
			revokeNow(s, admin, "이의 제기 수용: " + reply.trim(), now);
			outcome = "이의 제기가 받아들여져 「" + label + "」 제재가 취소됐어요.";
		} else {
			outcome = "검토 결과 「" + label + "」 제재는 그대로 유지돼요.";
		}
		// 알림 한 건: 결과 + 관리자의 답글 (취소 알림이 따로 가지 않음)
		notificationService.send(s.getUser().getUserId(), NotificationType.NOTICE, "이의 제기 결과가 도착했어요",
				outcome + "\n답변: " + reply.trim(), null);
		return AdminSanctionItem.from(s, now);
	}

	/** 취소 처리 공통: 취소 기록 + (영구 정지면) 다시 로그인할 수 있게. 정지 때 올린 토큰 버전은 그대로라 옛 토큰은 되살아나지 않음 */
	private static void revokeNow(UserSanction s, User admin, String reason, LocalDateTime now) {
		s.revoke(admin, reason, now);
		if (s.getSanctionType() == SanctionType.BAN) {
			s.getUser().liftBan();
		}
	}
}
