package com.bootcamp.backend.rating.entity;

import java.time.LocalDateTime;

import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.user.entity.User;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * 평가 - ratings (4-2 B5). 칸 선언만, 평가 등록 · 조회는 P6.
 * 완료된 배차 1건에 방향별 1번 (ux_rating_once). 1~5점, 자기 평가 불가. 완료 여부 · 당사자 여부는 서버가 확인.
 */
@Entity
@Table(name = "ratings")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Rating {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long ratingId;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "shipment_assignment_id", nullable = false)
	private ShipmentAssignment shipmentAssignment;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "shipment_id", nullable = false)
	private Shipment shipment;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 30)
	private RatingDirection direction;

	/** 평가한 사람 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "rater_user_id", nullable = false)
	private User raterUser;

	/** 평가받은 사람 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "rated_user_id", nullable = false)
	private User ratedUser;

	/** 1 ~ 5 (DB smallint) */
	@Column(nullable = false)
	private Short score;

	@Column(columnDefinition = "text")
	private String comment;

	@Column(nullable = false, updatable = false)
	private LocalDateTime createdAt;

	/** 평가 1건 (P6-3 RatingServiceImpl 이 완료 · 당사자 · 1번만을 먼저 검사) */
	public static Rating of(ShipmentAssignment assignment, RatingDirection direction, User rater, User rated,
			short score, String comment, LocalDateTime now) {
		Rating r = new Rating();
		r.shipmentAssignment = assignment;
		r.shipment = assignment.getShipment();
		r.direction = direction;
		r.raterUser = rater;
		r.ratedUser = rated;
		r.score = score;
		r.comment = comment;
		r.createdAt = now;
		return r;
	}
}
