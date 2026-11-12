package com.bootcamp.backend.user.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.bootcamp.backend.user.entity.UserBlock;

/** 차단 (P6-4). 진행 중 차단 = released_at IS NULL */
public interface UserBlockRepository extends JpaRepository<UserBlock, Long> {

	/** 내가 이 사람을 차단 중인지 (해제할 때) */
	Optional<UserBlock> findByBlockerUser_UserIdAndBlockedUser_UserIdAndReleasedAtIsNull(Long blockerUserId,
			Long blockedUserId);

	/** 내가 차단 중인 사람들 (최근 차단순) */
	@EntityGraph(attributePaths = "blockedUser")
	List<UserBlock> findByBlockerUser_UserIdAndReleasedAtIsNullOrderByCreatedAtDescBlockIdDesc(Long blockerUserId);

	/** 두 사람 사이에 진행 중 차단이 있는지 (어느 쪽이 차단했든) */
	@Query("""
			select count(ub) > 0 from UserBlock ub
			where ub.releasedAt is null
			  and ((ub.blockerUser.userId = :userA and ub.blockedUser.userId = :userB)
			    or (ub.blockerUser.userId = :userB and ub.blockedUser.userId = :userA))
			""")
	boolean existsActiveBetween(@Param("userA") Long userA, @Param("userB") Long userB);
}
