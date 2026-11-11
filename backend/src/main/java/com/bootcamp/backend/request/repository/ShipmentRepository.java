package com.bootcamp.backend.request.repository;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.QueryHints;
import org.springframework.data.repository.query.Param;

import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;

import jakarta.persistence.LockModeType;
import jakarta.persistence.QueryHint;

public interface ShipmentRepository extends JpaRepository<Shipment, Long> {

	// ===== 회사: 내 요청 =====
	Page<Shipment> findBySenderUser_UserId(Long userId, Pageable pageable);

	Page<Shipment> findBySenderUser_UserIdAndStatus(Long userId, ShipmentStatus status, Pageable pageable);

	long countBySenderUser_UserIdAndStatus(Long userId, ShipmentStatus status);

	/** 이 화주에게 이 상태의 요청이 있는지 (탈퇴 S6 차단) */
	boolean existsBySenderUser_UserIdAndStatusIn(Long userId, Collection<ShipmentStatus> statuses);

	long countBySenderUser_UserIdAndStatusAndUpdatedAtGreaterThanEqual(Long userId, ShipmentStatus status,
			LocalDateTime from);

	/** 이번 달 완료(화주 완료 확인)된 운송의 예상 운임 합계 — 대시보드 "이번 달 운송비 (완료 기준)" */
	@Query("""
			select coalesce(sum(s.estimatedFare), 0) from Shipment s
			where s.senderUser.userId = :userId
			  and s.status = com.bootcamp.backend.request.entity.ShipmentStatus.COMPLETED
			  and s.updatedAt >= :from
			""")
	BigDecimal sumFareSince(@Param("userId") Long userId, @Param("from") LocalDateTime from);

	// ===== 기사: 공개 요청 =====
	@EntityGraph(attributePaths = "senderCompany")
	Page<Shipment> findByStatus(ShipmentStatus status, Pageable pageable);

	/**
	 * 공개 목록 (P5-4): 배차 대기(REQUESTED)이면서, 정기 운송 우선 기사에게 제안 중(PENDING · 기한 전)인 요청은 뺀 것.
	 * 제안이 거절 · 만료되면 (또는 기한이 지나면) 자동으로 목록에 나타남
	 */
	@EntityGraph(attributePaths = "senderCompany")
	@Query(value = """
			select s from Shipment s
			where s.status = com.bootcamp.backend.request.entity.ShipmentStatus.REQUESTED
			  and not exists (select 1 from RecurringShipmentOffer o where o.shipment = s
			                  and o.status = com.bootcamp.backend.recurring.entity.RecurringOfferStatus.PENDING
			                  and o.expiresAt > :now)
			""", countQuery = """
			select count(s) from Shipment s
			where s.status = com.bootcamp.backend.request.entity.ShipmentStatus.REQUESTED
			  and not exists (select 1 from RecurringShipmentOffer o where o.shipment = s
			                  and o.status = com.bootcamp.backend.recurring.entity.RecurringOfferStatus.PENDING
			                  and o.expiresAt > :now)
			""")
	Page<Shipment> findOpen(@Param("now") LocalDateTime now, Pageable pageable);

	/** 수락할 때 같은 요청을 두 기사가 동시에 잡지 못하도록 행 잠금 (SELECT ... FOR UPDATE, 최대 3초 대기) */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
	@Query("select s from Shipment s where s.shipmentId = :id")
	Optional<Shipment> findByIdForUpdate(@Param("id") Long id);

	/** 정기 배송 회차가 만든 요청들을 순번 순서로 잠금 조회 (P5-3: 이미 만든 날을 쉬는 날로 바꿀 때 한 트랜잭션에서 처리) */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select s from Shipment s where s.recurringRunId = :runId order by s.recurringSlotNo")
	List<Shipment> findByRecurringRunIdForUpdate(@Param("runId") Long runId);
}
