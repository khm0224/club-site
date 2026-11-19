package com.bootcamp.backend.user.repository;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.QueryHints;
import org.springframework.data.repository.query.Param;

import com.bootcamp.backend.common.entity.VerificationStatus;
import com.bootcamp.backend.user.entity.Driver;

import jakarta.persistence.LockModeType;
import jakarta.persistence.QueryHint;

public interface DriverRepository extends JpaRepository<Driver, Long> {

	Optional<Driver> findByUser_UserId(Long userId);

	/** 프로필 사진 식별자로 그 기사를 찾음 (사진을 내려 줄 때, 사용자가 보낸 값이 아니라 DB 에 있는 값만 파일로 연결) */
	Optional<Driver> findByProfileImagePath(String profileImagePath);

	/** 기사 인증 신청: 같은 기사가 버튼을 두 번 눌러도 순서대로 처리되게 잠금 (5단계 1번) */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select d from Driver d where d.user.userId = :userId")
	Optional<Driver> findByUserIdForUpdate(@Param("userId") Long userId);

	/**
	 * P3-2 수락 · 지원 · 선정: 기사 행 잠금 (M4 동시 요청 대비, 3초 대기).
	 * 순서는 항상 요청(shipments) 행 먼저 → 기사 행
	 */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
	@Query("select d from Driver d where d.user.userId = :userId")
	Optional<Driver> findByUserIdForUpdateTimeout(@Param("userId") Long userId);

	/** 같은 면허번호를 쓰는 다른 승인 기사가 있는지 */
	boolean existsByLicenseNumberAndVerificationStatusAndDriverIdNot(String licenseNumber, VerificationStatus status,
			Long driverId);

	/** 같은 화물운송 자격번호를 쓰는 다른 승인 기사가 있는지 */
	boolean existsByFreightCertificateNumberAndVerificationStatusAndDriverIdNot(String freightCertificateNumber,
			VerificationStatus status, Long driverId);

	/** 이 회사 행을 본인 사업체로 쓰는 다른 기사가 있는지 */
	boolean existsByIndependentBusinessCompany_CompanyIdAndDriverIdNot(Long companyId, Long driverId);
}
