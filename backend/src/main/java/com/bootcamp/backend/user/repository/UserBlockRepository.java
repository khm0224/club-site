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

	/**
	 * 두 사람이 운송으로 엮인 적이 있는지 (REPORT 14): 한쪽이 요청을 낸(보낸 사람 · 작성자) 운송에
	 * 다른 쪽이 기사로 지원했거나 배차된 적이 있음. 상태는 상관없음 (취소 · 거절 · 완료 포함). 방향 상관없음
	 */
	@Query(value = """
			select exists (
			  select 1 from shipments s
			  join drivers d on d.user_id in (:userA, :userB)
			  where ((s.sender_user_id = :userA or s.created_by_user_id = :userA) and d.user_id = :userB
			      or (s.sender_user_id = :userB or s.created_by_user_id = :userB) and d.user_id = :userA)
			    and (exists (select 1 from shipment_applications a where a.shipment_id = s.shipment_id and a.driver_id = d.driver_id)
			      or exists (select 1 from shipment_assignments x where x.shipment_id = s.shipment_id and x.driver_id = d.driver_id))
			)
			""", nativeQuery = true)
	boolean existsShipmentBetween(@Param("userA") Long userA, @Param("userB") Long userB);
}
