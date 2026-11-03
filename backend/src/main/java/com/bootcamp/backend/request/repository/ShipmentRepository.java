package com.bootcamp.backend.request.repository;

import java.time.LocalDateTime;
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

	long countBySenderUser_UserIdAndStatusAndUpdatedAtGreaterThanEqual(Long userId, ShipmentStatus status,
			LocalDateTime from);

	/** 이번 달 등록한 요청(취소 제외)의 예상 요금 합계 */
	@Query("""
			select coalesce(sum(s.estimatedFee), 0) from Shipment s
			where s.senderUser.userId = :userId
			  and s.status <> com.bootcamp.backend.request.entity.ShipmentStatus.CANCELED
			  and s.requestedAt >= :from
			""")
	long sumFeeSince(@Param("userId") Long userId, @Param("from") LocalDateTime from);

	// ===== 기사: 공개 요청 =====
	@EntityGraph(attributePaths = "senderCompany")
	Page<Shipment> findByStatus(ShipmentStatus status, Pageable pageable);

	/** 수락할 때 같은 요청을 두 기사가 동시에 잡지 못하도록 행 잠금 (SELECT ... FOR UPDATE, 최대 3초 대기) */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
	@Query("select s from Shipment s where s.shipmentId = :id")
	Optional<Shipment> findByIdForUpdate(@Param("id") Long id);
}
