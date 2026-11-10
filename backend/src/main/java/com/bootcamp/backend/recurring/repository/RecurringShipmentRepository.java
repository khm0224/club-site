package com.bootcamp.backend.recurring.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import org.springframework.data.jpa.repository.JpaRepository;

import com.bootcamp.backend.recurring.entity.RecurringShipment;

import jakarta.persistence.LockModeType;

public interface RecurringShipmentRepository extends JpaRepository<RecurringShipment, Long> {

	/** 내가 만든 규칙 (최근 것 먼저). 원본 요청 · 우선 기사 이름을 같이 읽음 */
	@Query("""
			select r from RecurringShipment r join fetch r.templateShipment
			left join fetch r.preferredDriver pd left join fetch pd.user
			where r.createdByUser.userId = :userId
			order by r.recurringId desc
			""")
	List<RecurringShipment> findMine(@Param("userId") Long userId);

	/** 상태를 바꾸거나 수정할 때 행 잠금 (스케줄러 · 다른 요청과 겹치지 않게) */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select r from RecurringShipment r where r.recurringId = :id")
	Optional<RecurringShipment> findByIdForUpdate(@Param("id") Long id);
}
