package com.bootcamp.backend.rating.service;

import com.bootcamp.backend.rating.dto.RatingItem;
import com.bootcamp.backend.rating.dto.RatingRequest;
import com.bootcamp.backend.rating.dto.RatingStatus;
import com.bootcamp.backend.rating.dto.RatingSummary;

/**
 * P6-3 평가: 완료(COMPLETED)된 배차에서 화주 → 기사, 기사 → 화주 각 1번 (1~5점 + 한 줄).
 */
public interface RatingService {

	/** 기사: 내 배차의 화주 평가 */
	RatingItem rateShipper(Long userId, Long assignmentId, RatingRequest request);

	/** 화주: 내 요청의 (완료된) 배차 기사 평가 */
	RatingItem rateDriver(Long userId, Long shipmentId, RatingRequest request);

	RatingStatus statusForDriver(Long userId, Long assignmentId);

	RatingStatus statusForShipper(Long userId, Long shipmentId);

	/** 받은 평가 요약 (누구나 조회, 로그인 필요) */
	RatingSummary summary(Long userId);
}
