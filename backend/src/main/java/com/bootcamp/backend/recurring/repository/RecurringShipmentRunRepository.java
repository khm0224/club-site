package com.bootcamp.backend.recurring.repository;

import java.time.LocalDate;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.bootcamp.backend.recurring.entity.RecurringShipmentRun;

public interface RecurringShipmentRunRepository extends JpaRepository<RecurringShipmentRun, Long> {

	/** 이 규칙의 이 날짜 회차가 이미 있는지 (스케줄러가 두 번 돌아도 중복 생성 안 함. 마지막 방어선은 ux_recurring_run_date) */
	boolean existsByRecurring_RecurringIdAndServiceDate(Long recurringId, LocalDate serviceDate);

	/** 이 규칙의 이 날짜 회차 (P5-3: 이미 요청이 만들어진 날인지 · 그 요청들 찾기) */
	Optional<RecurringShipmentRun> findByRecurring_RecurringIdAndServiceDate(Long recurringId, LocalDate serviceDate);
}
