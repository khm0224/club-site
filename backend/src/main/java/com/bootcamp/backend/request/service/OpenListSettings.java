package com.bootcamp.backend.request.service;

import java.time.LocalDateTime;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * 기사 공개 목록의 "오래 기다리는 요청" 기준값 (기사 목록 정렬 · 화주 알림이 같이 씀 → 두 곳이 서로 다른 기준을 보지 않게 한 곳에서만 읽음).
 * - boostAfterMinutes: 등록 후 이 시간(분)이 지나도 기사가 정해지지 않으면 목록 위쪽으로 올림. 기본 1440 = 24시간
 * - noticeWindowMinutes: 올라간 지 이 시간(분) 안인 요청에만 화주에게 알림. 기본 720 = 12시간
 */
@Component
public class OpenListSettings {

	private final long boostAfterMinutes;
	private final long noticeWindowMinutes;

	public OpenListSettings(@Value("${app.open-list.boost-after-minutes:1440}") long boostAfterMinutes,
			@Value("${app.open-list.notice-window-minutes:720}") long noticeWindowMinutes) {
		this.boostAfterMinutes = boostAfterMinutes;
		this.noticeWindowMinutes = noticeWindowMinutes;
	}

	public long boostAfterMinutes() {
		return boostAfterMinutes;
	}

	/** 이 시각보다 먼저 등록된 요청이 "오래 기다린" 요청 */
	public LocalDateTime boostBefore(LocalDateTime now) {
		return now.minusMinutes(boostAfterMinutes);
	}

	/** 알림 대상 창의 시작: 이 시각보다 늦게 등록된(= 방금 올라간) 요청만 */
	public LocalDateTime noticeWindowStart(LocalDateTime now) {
		return boostBefore(now).minusMinutes(noticeWindowMinutes);
	}
}
