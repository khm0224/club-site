package com.bootcamp.backend.rating.dto;

/**
 * 한 배차의 평가 상태 (화면에서 평가 버튼을 보일지).
 * canRate = 완료(COMPLETED)됐고 내가 아직 안 남김. mine = 내가 남긴 평가, received = 상대가 나에게 남긴 평가 (없으면 NULL)
 */
public record RatingStatus(boolean canRate, String targetName, RatingItem mine, RatingItem received) {
}
