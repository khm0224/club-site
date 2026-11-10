package com.bootcamp.backend.recurring.repository;

import java.time.LocalDate;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.bootcamp.backend.recurring.entity.RecurringShipmentException;

public interface RecurringShipmentExceptionRepository extends JpaRepository<RecurringShipmentException, Long> {

	/** 규칙 · 날짜당 예외는 1건 (ux_recurring_exception_date) */
	Optional<RecurringShipmentException> findByRecurring_RecurringIdAndServiceDate(Long recurringId,
			LocalDate serviceDate);
}
