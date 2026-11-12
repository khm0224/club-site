package com.bootcamp.backend.recurring.repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.bootcamp.backend.recurring.entity.RecurringOfferStatus;
import com.bootcamp.backend.recurring.entity.RecurringShipmentOffer;

import jakarta.persistence.LockModeType;

public interface RecurringShipmentOfferRepository extends JpaRepository<RecurringShipmentOffer, Long> {

	/** 이 요청에 걸린 PENDING 제안 (같은 요청에 PENDING 은 1건, ux_recurring_pending_offer) */
	@Query("""
			select o from RecurringShipmentOffer o join fetch o.driver d join fetch d.user
			where o.shipment.shipmentId = :shipmentId and o.status = com.bootcamp.backend.recurring.entity.RecurringOfferStatus.PENDING
			""")
	Optional<RecurringShipmentOffer> findPendingByShipmentId(@Param("shipmentId") Long shipmentId);

	/** 내가 응답할 수 있는 제안 (대기 중 + 기한 전 + 요청이 아직 배차 대기), 기한이 가까운 순 */
	@Query("""
			select o from RecurringShipmentOffer o join fetch o.shipment
			where o.driver.user.userId = :userId
			  and o.status = com.bootcamp.backend.recurring.entity.RecurringOfferStatus.PENDING and o.expiresAt > :now
			  and o.shipment.status = com.bootcamp.backend.request.entity.ShipmentStatus.REQUESTED
			order by o.expiresAt, o.offerId
			""")
	List<RecurringShipmentOffer> findMyOpen(@Param("userId") Long userId, @Param("now") LocalDateTime now);

	/** 제안 수락 잠그기 전 값 조회 (엔티티를 읽지 않음 → 뒤의 잠금 조회가 옛 값을 돌려주지 않게) */
	@Query("""
			select o.shipment.shipmentId as shipmentId, o.shipment.groupId as groupId, o.driver.user.userId as driverUserId
			from RecurringShipmentOffer o where o.offerId = :id
			""")
	Optional<AcceptRef> findAcceptRef(@Param("id") Long id);

	interface AcceptRef {
		Long getShipmentId();

		UUID getGroupId();

		Long getDriverUserId();
	}

	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select o from RecurringShipmentOffer o join fetch o.shipment where o.offerId = :id")
	Optional<RecurringShipmentOffer> findByIdForUpdate(@Param("id") Long id);

	/** 이 회원(기사)이 받은 이 상태의 제안 (회원 탈퇴: 대기 제안을 닫아 요청을 다시 공개) */
	List<RecurringShipmentOffer> findByDriver_User_UserIdAndStatus(Long userId, RecurringOfferStatus status);

	/** 기한이 지났는데 아직 PENDING 인 제안 (스케줄러가 EXPIRED 로 닫음) */
	List<RecurringShipmentOffer> findByStatusAndExpiresAtLessThanEqual(RecurringOfferStatus status, LocalDateTime now);
}
