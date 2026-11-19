package com.bootcamp.backend.report.service;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.report.dto.SanctionItem;
import com.bootcamp.backend.report.repository.UserSanctionRepository;

import lombok.RequiredArgsConstructor;

/**
 * "지금 일시 정지 중인가?" (3차 01 C1 ⑤, 02 SD3 ②). 새 일을 시작하는 곳들이 이 함수 하나를 부름.
 * - 일시 정지 = user_sanctions 의 유효한 줄 (취소 안 됨, 시작 ≤ 지금 < 끝). users.status 는 그대로.
 * - 기간이 끝나면 저절로 풀림 (해제 스케줄러 없음). 서버 시계 사용 (ClockConfig).
 * - 로그인 필터는 건드리지 않음. 막는 것은 "새 일"뿐: 요청 등록 · 정기 배송 만들기 · 지원자 선정 · 직접 배차(화주),
 *   지원 · 배차 수락 · 정기 제안 수락(기사). 하던 운송 · 완료 확인 · 정산 · 내역 보기는 그대로 됨.
 */
@Service
@RequiredArgsConstructor
public class SanctionService {

	private static final DateTimeFormatter END_FORMAT = DateTimeFormatter.ofPattern("M월 d일 HH:mm");

	private final UserSanctionRepository sanctionRepository;
	private final Clock clock;

	/** 지금 효력이 있는 일시 정지. 여럿이면 가장 늦게 끝나는 것 */
	public record ActiveSuspension(Long sanctionId, String reason, LocalDateTime endsAt) {

		public String endLabel() {
			return endsAt.format(END_FORMAT);
		}
	}

	@Transactional(readOnly = true)
	public Optional<ActiveSuspension> activeSuspension(Long userId) {
		return sanctionRepository.findActiveSuspensions(userId, LocalDateTime.now(clock), PageRequest.of(0, 1)).stream()
				.findFirst().map(s -> new ActiveSuspension(s.getSanctionId(), s.getReason(), s.getEndsAt()));
	}

	/** 내가 받은 제재 전부 (최근 것부터). 화면의 정지 안내 · 내 제재 내역용 */
	@Transactional(readOnly = true)
	public List<SanctionItem> mine(Long userId) {
		LocalDateTime now = LocalDateTime.now(clock);
		return sanctionRepository.findByUser_UserIdOrderBySanctionIdDesc(userId).stream()
				.map(s -> SanctionItem.from(s, now)).toList();
	}

	/** 본인이 새 일을 하려 할 때: 정지 중이면 403, 사유와 끝나는 시각을 보여 줌 (action 예: "새 운송 요청을 등록할") */
	@Transactional(readOnly = true)
	public void requireNotSuspended(Long userId, String action) {
		activeSuspension(userId).ifPresent(s -> {
			throw BusinessException.forbidden("일시 정지 중이라 " + action + " 수 없습니다. (사유: " + s.reason() + ", "
					+ s.endLabel() + "까지)");
		});
	}

	/**
	 * 다른 사람도 볼 수 있는 문구 (예: 화주가 정지 중인 기사를 고를 때): 사유는 빼고 끝나는 시각만.
	 * 사유는 당사자에게 보여 주는 글이라 제3자에게 내려 주지 않음
	 */
	public static String publicMessage(String action, ActiveSuspension s) {
		return "일시 정지 중이라 " + action + " 수 없습니다. (" + s.endLabel() + "까지)";
	}
}
