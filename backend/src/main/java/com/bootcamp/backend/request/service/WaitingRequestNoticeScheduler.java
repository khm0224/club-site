package com.bootcamp.backend.request.service;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import lombok.RequiredArgsConstructor;

/**
 * 오래 기다리는 요청 알림을 10분마다(Asia/Seoul) 보냄. 끄려면 app.open-list.scheduler-enabled=false (테스트), 주기는 app.open-list.notice-cron.
 */
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "app.open-list.scheduler-enabled", havingValue = "true", matchIfMissing = true)
public class WaitingRequestNoticeScheduler {

	private final WaitingRequestNoticeService noticeService;

	@Scheduled(cron = "${app.open-list.notice-cron:0 */10 * * * *}", zone = "Asia/Seoul")
	public void notifyWaiting() {
		noticeService.notifyWaiting();
	}
}
