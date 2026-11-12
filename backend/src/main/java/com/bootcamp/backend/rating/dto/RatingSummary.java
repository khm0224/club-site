package com.bootcamp.backend.rating.dto;

import java.util.List;

/** 받은 평가 요약: 평균(소수 1자리, 없으면 NULL) · 개수 · 최근 한 줄 평 5개 */
public record RatingSummary(Long userId, Double average, long count, List<RatingItem> recent) {
}
