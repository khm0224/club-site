package com.bootcamp.backend.assignment.service;

import java.time.Clock;
import java.time.LocalDateTime;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import lombok.RequiredArgsConstructor;

/**
 * 매분 수락 기한이 지난 배차를 종료한 뒤, 상차 시각에 도달한 미배차 요청을 최종 취소합니다.
 * 끄려면 app.assignment.scheduler-enabled=false (테스트), 주기를 바꾸려면 app.assignment.expire-cron
 */
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "app.assignment.scheduler-enabled", havingValue = "true", matchIfMissing = true)
public class AssignmentExpiryScheduler {

	private final AssignmentExpiryService expiryService;
	private final Clock clock;
    private final com.bootcamp.backend.request.service.RequestDeadlineService requestDeadlines;

	@Scheduled(cron = "${app.assignment.expire-cron:0 * * * * *}", zone = "Asia/Seoul")
	public void expirePending() {
        var now = LocalDateTime.now(clock);
		expiryService.expireDue(now);
        requestDeadlines.cancelDue(now);
	}
}
