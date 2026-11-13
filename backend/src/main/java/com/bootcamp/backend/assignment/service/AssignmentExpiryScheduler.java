package com.bootcamp.backend.assignment.service;

import java.time.Clock;
import java.time.LocalDateTime;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import lombok.RequiredArgsConstructor;

/**
 * 10번 #16 수락 기한이 지난 수락 대기 배차를 5분마다(Asia/Seoul) 취소하고 요청을 다시 공고.
 * 끄려면 app.assignment.scheduler-enabled=false (테스트), 주기를 바꾸려면 app.assignment.expire-cron
 */
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "app.assignment.scheduler-enabled", havingValue = "true", matchIfMissing = true)
public class AssignmentExpiryScheduler {

	private final AssignmentExpiryService expiryService;
	private final Clock clock;

	@Scheduled(cron = "${app.assignment.expire-cron:0 */5 * * * *}", zone = "Asia/Seoul")
	public void expirePending() {
		expiryService.expireDue(LocalDateTime.now(clock));
	}
}
