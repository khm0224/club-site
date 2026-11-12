package com.bootcamp.backend.rating.dto;

import java.time.LocalDateTime;

import com.bootcamp.backend.rating.entity.Rating;
import com.bootcamp.backend.rating.entity.RatingDirection;

/** 평가 1건 */
public record RatingItem(Long ratingId, RatingDirection direction, String raterName, String ratedName, int score,
		String comment, LocalDateTime createdAt) {

	public static RatingItem from(Rating r) {
		return new RatingItem(r.getRatingId(), r.getDirection(), r.getRaterUser().getName(),
				r.getRatedUser().getName(), r.getScore(), r.getComment(), r.getCreatedAt());
	}
}
