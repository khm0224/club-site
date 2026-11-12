package com.bootcamp.backend.rating.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.bootcamp.backend.rating.entity.Rating;
import com.bootcamp.backend.rating.entity.RatingDirection;

/** 평가 (P6-3) */
public interface RatingRepository extends JpaRepository<Rating, Long> {

	boolean existsByShipmentAssignment_ShipmentAssignmentIdAndDirection(Long shipmentAssignmentId,
			RatingDirection direction);

	Optional<Rating> findByShipmentAssignment_ShipmentAssignmentIdAndDirection(Long shipmentAssignmentId,
			RatingDirection direction);

	/** 받은 평가 평균 · 개수 (없으면 평균 NULL, 개수 0) */
	@Query("select avg(r.score) as average, count(r) as count from Rating r where r.ratedUser.userId = :userId")
	Summary summarize(@Param("userId") Long userId);

	/** 받은 평가 최근 것부터 (한 줄 평 보기) */
	List<Rating> findTop5ByRatedUser_UserIdOrderByRatingIdDesc(Long userId);

	interface Summary {
		Double getAverage();

		long getCount();
	}
}
