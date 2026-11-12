package com.bootcamp.backend.settlement.repository;

import java.util.Collection;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.bootcamp.backend.settlement.entity.Settlement;
import com.bootcamp.backend.settlement.entity.SettlementStatus;

import jakarta.persistence.LockModeType;

/** 정산 (P6-1) */
public interface SettlementRepository extends JpaRepository<Settlement, Long> {

	boolean existsByShipmentAssignment_ShipmentAssignmentId(Long shipmentAssignmentId);

	/** 기사: 내 정산 (최신순은 Pageable 정렬) */
	@EntityGraph(attributePaths = { "shipment", "payeeCompany" })
	Page<Settlement> findByDriver_DriverId(Long driverId, Pageable pageable);

	/** 관리자: 상태별 목록 */
	@EntityGraph(attributePaths = { "shipment", "payeeCompany", "driver", "driver.user" })
	Page<Settlement> findByStatusIn(Collection<SettlementStatus> statuses, Pageable pageable);

	/** 관리자 상태 변경: 행 잠금 (두 사람이 동시에 확정 · 지급하지 않게) */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select s from Settlement s where s.settlementId = :id")
	Optional<Settlement> findByIdForUpdate(@Param("id") Long id);
}
