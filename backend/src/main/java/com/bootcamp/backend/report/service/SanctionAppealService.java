package com.bootcamp.backend.report.service;

import java.time.Clock;
import java.time.LocalDateTime;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.report.dto.SanctionItem;
import com.bootcamp.backend.report.entity.UserSanction;
import com.bootcamp.backend.report.repository.UserSanctionRepository;

import lombok.RequiredArgsConstructor;

/**
 * 3차 C1 ⑤ 이의 제기 (01_추가기능 C1 ⑦, C2) — 제재 받은 사람 쪽.
 * 내 제재 1건에 한 번, 글은 앞뒤 공백을 뺀 10~1,000자. 남의 제재는 404 (있는지도 알리지 않음).
 * 취소된 제재 · 영구 정지(로그인이 안 됨)는 못 냄. 정지 중이어도 낼 수 있음 (새 일만 막히므로).
 * 관리자가 답하는 쪽은 AdminSanctionService.replyToAppeal.
 */
@Service
@Transactional
@RequiredArgsConstructor
public class SanctionAppealService {

	static final int MIN_LENGTH = 10;
	static final int MAX_LENGTH = 1000;

	private final UserSanctionRepository sanctionRepository;
	private final Clock clock;

	public SanctionItem appeal(Long userId, Long sanctionId, String text) {
		String trimmed = text.trim();
		if (trimmed.length() < MIN_LENGTH || trimmed.length() > MAX_LENGTH) {
			throw BusinessException.badRequest(
					"이의 제기 내용은 " + MIN_LENGTH + "자 이상 " + String.format("%,d", MAX_LENGTH) + "자 이하로 적어 주세요.");
		}
		UserSanction s = sanctionRepository.findByIdForUpdate(sanctionId)
				.filter(x -> x.getUser().getUserId().equals(userId))
				.orElseThrow(() -> BusinessException.notFound("제재를 찾을 수 없습니다."));
		LocalDateTime now = LocalDateTime.now(clock);
		s.appeal(trimmed, now);
		return SanctionItem.from(s, now);
	}
}
