package com.bootcamp.backend.recurring.repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.bootcamp.backend.recurring.entity.RecurringShipment;
import com.bootcamp.backend.recurring.entity.RecurringStatus;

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

	/** 이 사람이 만든 규칙 중 이 상태가 아닌 것 (회원 탈퇴: 종료되지 않은 규칙을 모두 종료) */
	List<RecurringShipment> findByCreatedByUser_UserIdAndStatusNot(Long userId, RecurringStatus status);

	/** 이 회원(기사)이 우선 기사로 지정된 규칙 (회원 탈퇴: 지정 해제) */
	List<RecurringShipment> findByPreferredDriver_User_UserId(Long userId);

	/**
	 * 이 날짜에 회차를 만들 수 있는 규칙 번호 (P5-2): 운행 중(ACTIVE)이고 기간 안이거나, 그 날짜에 추가 운행(EXTRA) 예외가 있는 것.
	 * 요일 · 날짜 예외 적용은 RecurringPlanner 가 규칙마다 판단
	 */
	@Query("""
			select r.recurringId from RecurringShipment r
			where r.status = com.bootcamp.backend.recurring.entity.RecurringStatus.ACTIVE
			  and ((r.startDate <= :date and r.endDate >= :date)
			       or exists (select 1 from RecurringShipmentException e
			                  where e.recurring = r and e.serviceDate = :date
			                    and e.exceptionType = com.bootcamp.backend.recurring.entity.RecurringExceptionType.EXTRA))
			order by r.recurringId
			""")
	List<Long> findGeneratableIds(@Param("date") LocalDate date);

	/** 상태를 바꾸거나 수정할 때 행 잠금 (스케줄러 · 다른 요청과 겹치지 않게) */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select r from RecurringShipment r where r.recurringId = :id")
	Optional<RecurringShipment> findByIdForUpdate(@Param("id") Long id);
}
