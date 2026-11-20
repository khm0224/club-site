package com.bootcamp.backend.report.repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.bootcamp.backend.report.entity.UserSanction;

import jakarta.persistence.LockModeType;

/** 제재 (3차 C1) */
public interface UserSanctionRepository extends JpaRepository<UserSanction, Long> {

	/** 이 사람이 받은 제재 수 (취소된 것 포함, 관리자 상세에서 "지난 제재") */
	long countByUser_UserId(Long userId);

	/** 그중 관리자가 취소(revoke)한 제재 수 */
	long countByUser_UserIdAndRevokedAtIsNotNull(Long userId);

	/**
	 * 지금 효력이 있는 일시 정지 (취소 안 됨, 시작 ≤ 지금 < 끝). 끝나는 시각이 가장 늦은 것부터.
	 * (user_id, sanction_type, ends_at) 인덱스를 탐. 기간이 지나면 저절로 안 걸리므로 해제 작업이 필요 없음
	 */
	@Query("""
			select s from UserSanction s
			where s.user.userId = :userId
			  and s.sanctionType = com.bootcamp.backend.report.entity.SanctionType.SUSPENSION
			  and s.revokedAt is null and s.startsAt <= :now and s.endsAt > :now
			order by s.endsAt desc
			""")
	List<UserSanction> findActiveSuspensions(@Param("userId") Long userId, @Param("now") LocalDateTime now,
			Pageable pageable);

	/** 내 제재 내역 (최근 것부터) */
	List<UserSanction> findByUser_UserIdOrderBySanctionIdDesc(Long userId);

	/** 취소 · 이의 제기 처리 전에 행을 잠금 */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select s from UserSanction s where s.sanctionId = :id")
	Optional<UserSanction> findByIdForUpdate(@Param("id") Long id);

	/** 관리자 목록: 전체, 최근 것부터 (이름을 같이 읽음) */
	@EntityGraph(attributePaths = { "user", "createdByUser" })
	@Query("select s from UserSanction s order by s.sanctionId desc")
	Page<UserSanction> findAllRecent(Pageable pageable);

	/** 관리자 목록: 이의 제기가 들어왔고 아직 답하지 않은 것 (오래된 것부터) */
	@EntityGraph(attributePaths = { "user", "createdByUser" })
	@Query("""
			select s from UserSanction s
			where s.appealedAt is not null and s.appealRepliedAt is null
			order by s.appealedAt asc, s.sanctionId asc
			""")
	Page<UserSanction> findAppealPending(Pageable pageable);

	/** 관리자 목록: 지금 효력이 있는 것만 (일시 정지 · 영구 정지) */
	@EntityGraph(attributePaths = { "user", "createdByUser" })
	@Query("""
			select s from UserSanction s
			where s.sanctionType <> com.bootcamp.backend.report.entity.SanctionType.WARNING
			  and s.revokedAt is null and s.startsAt <= :now and (s.endsAt is null or s.endsAt > :now)
			order by s.sanctionId desc
			""")
	Page<UserSanction> findActiveRecent(@Param("now") LocalDateTime now, Pageable pageable);
}
