package com.bootcamp.backend.verification.repository;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.bootcamp.backend.verification.entity.ApplicationStatus;
import com.bootcamp.backend.verification.entity.DriverApplication;

public interface DriverApplicationRepository extends JpaRepository<DriverApplication, Long> {

	/** 가장 최근 신청서 (내 인증 상태 · 입력칸 미리 채우기) */
	Optional<DriverApplication> findFirstByDriver_DriverIdOrderByApplicationIdDesc(Long driverId);

	/** 가장 최근의 특정 상태 신청서 (승인된 방식 · 소속 표시) */
	Optional<DriverApplication> findFirstByDriver_DriverIdAndStatusOrderByApplicationIdDesc(Long driverId,
			ApplicationStatus status);
}
