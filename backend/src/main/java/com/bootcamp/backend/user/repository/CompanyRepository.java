package com.bootcamp.backend.user.repository;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.bootcamp.backend.user.entity.Company;

import jakarta.persistence.LockModeType;

public interface CompanyRepository extends JpaRepository<Company, Long> {

	boolean existsByBusinessNumber(String businessNumber);

	Optional<Company> findByBusinessNumber(String businessNumber);

	/** 회사 화주 가입: 인증 전 행에 붙기 전 잠금 (인증과 동시에 일어나면 인증이 끝날 때까지 기다림, 6단계) */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select c from Company c where c.businessNumber = :businessNumber")
	Optional<Company> findByBusinessNumberForUpdate(@Param("businessNumber") String businessNumber);

	/** 회사 인증: 같은 회사의 담당자 두 명이 동시에 인증하지 못하게 잠금 (6단계 2번) */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select c from Company c where c.companyId = :companyId")
	Optional<Company> findByIdForUpdate(@Param("companyId") Long companyId);
}
