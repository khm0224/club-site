package com.bootcamp.backend.report.repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.bootcamp.backend.report.entity.Report;
import com.bootcamp.backend.report.entity.ReportStatus;

import jakarta.persistence.LockModeType;

/** 신고 (3차 C1) */
public interface ReportRepository extends JpaRepository<Report, Long> {

	boolean existsByReporterUser_UserIdAndShipmentAssignment_ShipmentAssignmentId(Long reporterUserId,
			Long shipmentAssignmentId);

	/** 하루 신고 수 (서버를 다시 켜도 유지되도록 메모리가 아니라 DB 로 셈, 02 SD4 ③) */
	long countByReporterUser_UserIdAndCreatedAtGreaterThanEqual(Long reporterUserId, LocalDateTime since);

	// ===== 관리자 (②) =====

	/** 처리 · 검토 전에 같은 신고를 두 관리자가 동시에 처리하지 못하게 행을 잠금 */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select r from Report r where r.reportId = :id")
	Optional<Report> findByIdForUpdate(@Param("id") Long id);

	/** 관리자 목록: 상태별 (이름 · 운송을 같이 읽어 줄마다 다시 조회하지 않음) */
	@EntityGraph(attributePaths = { "reporterUser", "reportedUser", "shipment" })
	Page<Report> findByStatusIn(Collection<ReportStatus> statuses, Pageable pageable);

	@Override
	@EntityGraph(attributePaths = { "reporterUser", "reportedUser", "shipment" })
	Page<Report> findAll(Pageable pageable);

	/** 관리자 상세의 "이 사람의 신고 기록" */
	long countByReporterUser_UserId(Long userId);

	long countByReporterUser_UserIdAndStatus(Long userId, ReportStatus status);

	long countByReportedUser_UserId(Long userId);

	/** 내가 낸 신고 최근 것부터. 신고당한 사람 이름을 같이 읽음 (내가 낸 것만 — 신고당한 사람은 이 목록으로 못 봄) */
	@Query("""
			select r from Report r join fetch r.reportedUser
			where r.reporterUser.userId = :userId
			order by r.reportId desc
			""")
	List<Report> findMine(@Param("userId") Long userId, Pageable pageable);
}
