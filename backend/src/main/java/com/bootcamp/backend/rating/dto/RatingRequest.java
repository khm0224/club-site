package com.bootcamp.backend.rating.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** 평가 남기기 { score 1~5, comment? 한 줄 } */
public record RatingRequest(
		@NotNull(message = "별점을 골라 주세요.") @Min(value = 1, message = "별점은 1~5점입니다.") @Max(value = 5, message = "별점은 1~5점입니다.") Integer score,
		@Size(max = 200, message = "한 줄 평은 200자까지 쓸 수 있습니다.") String comment) {
}
