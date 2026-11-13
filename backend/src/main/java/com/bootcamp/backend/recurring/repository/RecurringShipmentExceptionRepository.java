package com.bootcamp.backend.recurring.repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.bootcamp.backend.recurring.entity.RecurringShipmentException;

public interface RecurringShipmentExceptionRepository extends JpaRepository<RecurringShipmentException, Long> {

	/** 규칙 · 날짜당 예외는 1건 (ux_recurring_exception_date) */
	Optional<RecurringShipmentException> findByRecurring_RecurringIdAndServiceDate(Long recurringId,
			LocalDate serviceDate);

	boolean existsByRecurring_RecurringIdAndServiceDate(Long recurringId, LocalDate serviceDate);

	/** 규칙의 예외 목록 (날짜순) */
	List<RecurringShipmentException> findByRecurring_RecurringIdOrderByServiceDate(Long recurringId);

	/** 이 규칙의 예외인지까지 같이 확인 (남의 규칙 예외를 번호로 건드리지 못하게) */
	Optional<RecurringShipmentException> findByExceptionIdAndRecurring_RecurringId(Long exceptionId, Long recurringId);
}
