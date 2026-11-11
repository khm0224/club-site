package com.bootcamp.backend.recurring.service;

import java.time.LocalDate;
import java.time.ZoneId;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import lombok.RequiredArgsConstructor;

/**
 * P5-2 매일 새벽(Asia/Seoul) 3일 뒤까지의 정기 배송 요청을 미리 만듦.
 * 끄려면 app.recurring.scheduler-enabled=false (테스트), 시각을 바꾸려면 app.recurring.cron
 */
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "app.recurring.scheduler-enabled", havingValue = "true", matchIfMissing = true)
public class RecurringScheduler {

	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

	private final RecurringGenerationService generationService;
	private final RecurringOfferService offerService;

	@Scheduled(cron = "${app.recurring.cron:0 10 3 * * *}", zone = "Asia/Seoul")
	public void generateUpcoming() {
		generationService.generateUpcoming(LocalDate.now(SEOUL));
	}

	/** P5-4 응답 기한이 지난 우선 기사 제안을 닫음 (5분마다). 기한이 지난 제안은 닫히기 전에도 이미 공개 목록에는 나타남 */
	@Scheduled(cron = "${app.recurring.offer-cron:0 */5 * * * *}", zone = "Asia/Seoul")
	public void expireOffers() {
		offerService.expireDue();
	}
}
