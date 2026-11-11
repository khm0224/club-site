package com.bootcamp.backend.request.repository;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.QueryHints;
import org.springframework.data.repository.query.Param;

import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;

import jakarta.persistence.LockModeType;
import jakarta.persistence.QueryHint;

public interface ShipmentRepository extends JpaRepository<Shipment, Long> {

	// ===== 회사: 내 요청 =====
	Page<Shipment> findBySenderUser_UserId(Long userId, Pageable pageable);

	Page<Shipment> findBySenderUser_UserIdAndStatus(Long userId, ShipmentStatus status, Pageable pageable);

	long countBySenderUser_UserIdAndStatus(Long userId, ShipmentStatus status);

	/** 이 화주에게 이 상태의 요청이 있는지 (탈퇴 S6 차단) */
	boolean existsBySenderUser_UserIdAndStatusIn(Long userId, Collection<ShipmentStatus> statuses);

	long countBySenderUser_UserIdAndStatusAndUpdatedAtGreaterThanEqual(Long userId, ShipmentStatus status,
			LocalDateTime from);

	/** 이번 달 완료(화주 완료 확인)된 운송의 예상 운임 합계 — 대시보드 "이번 달 운송비 (완료 기준)" */
	@Query("""
			select coalesce(sum(s.estimatedFare), 0) from Shipment s
			where s.senderUser.userId = :userId
			  and s.status = com.bootcamp.backend.request.entity.ShipmentStatus.COMPLETED
			  and s.updatedAt >= :from
			""")
	BigDecimal sumFareSince(@Param("userId") Long userId, @Param("from") LocalDateTime from);

	// ===== 기사: 공개 요청 =====
	@EntityGraph(attributePaths = "senderCompany")
	Page<Shipment> findByStatus(ShipmentStatus status, Pageable pageable);

	/**
	 * P3-1 기사 공개 목록 (M1): REQUESTED 이고 상차 시각이 지금 이후. 묶음(group_id)은 남은 행 중 번호가 가장 작은 1행만
	 * → 묶음 1줄 = 지원 가능한 행 하나 (상세도 그 행으로 열림). 정렬 · 쪽 나누기는 이 대표 행 기준.
	 * P6 차단 (B5): 보는 기사(viewerUserId)와 화주 사이에 진행 중 차단이 있으면(어느 쪽이 차단했든) 빠짐.
	 *   where 와 countQuery 에 같은 조건. Java 에서 결과를 걸러 내면 쪽 크기 · 전체 건수가 틀어지므로 쿼리 안에서 거름.
	 *   viewerUserId 가 null 이면 비교가 모두 거짓 → 거르지 않음.
	 */
	@EntityGraph(attributePaths = "senderCompany")
	@Query(value = """
			select s from Shipment s
			where s.status = com.bootcamp.backend.request.entity.ShipmentStatus.REQUESTED and s.pickupAt > :now
			  and (s.groupId is null or s.shipmentId = (
			    select min(g.shipmentId) from Shipment g
			    where g.groupId = s.groupId
			      and g.status = com.bootcamp.backend.request.entity.ShipmentStatus.REQUESTED and g.pickupAt > :now))
			  and not exists (
			    select 1 from UserBlock ub
			    where ub.releasedAt is null
			      and ((ub.blockerUser.userId = :viewerUserId and ub.blockedUser = s.senderUser)
			        or (ub.blockedUser.userId = :viewerUserId and ub.blockerUser = s.senderUser)))
			""", countQuery = """
			select count(s) from Shipment s
			where s.status = com.bootcamp.backend.request.entity.ShipmentStatus.REQUESTED and s.pickupAt > :now
			  and (s.groupId is null or s.shipmentId = (
			    select min(g.shipmentId) from Shipment g
			    where g.groupId = s.groupId
			      and g.status = com.bootcamp.backend.request.entity.ShipmentStatus.REQUESTED and g.pickupAt > :now))
			  and not exists (
			    select 1 from UserBlock ub
			    where ub.releasedAt is null
			      and ((ub.blockerUser.userId = :viewerUserId and ub.blockedUser = s.senderUser)
			        or (ub.blockedUser.userId = :viewerUserId and ub.blockerUser = s.senderUser)))
			""")
	Page<Shipment> findOpenRepresentatives(@Param("now") LocalDateTime now,
			@Param("viewerUserId") Long viewerUserId, Pageable pageable);

	/** P3-1 묶음 대수 (목록 한 쪽의 묶음들을 쿼리 1번으로). total = 취소 아닌 행, remaining = 공개 조건(M1)인 행 */
	@Query("""
			select s.groupId as groupId, count(s) as total,
			       sum(case when s.status = com.bootcamp.backend.request.entity.ShipmentStatus.REQUESTED
			                 and s.pickupAt > :now then 1 else 0 end) as remaining
			from Shipment s
			where s.groupId in :groupIds and s.status <> com.bootcamp.backend.request.entity.ShipmentStatus.CANCELLED
			group by s.groupId
			""")
	List<GroupCount> countGroups(@Param("groupIds") Collection<UUID> groupIds, @Param("now") LocalDateTime now);

	/** P3-3 지원 대상 찾기 (잠그기 전, 엔티티를 읽지 않는 값 조회). 없는 번호 · 단독 요청은 null */
	@Query("select s.groupId from Shipment s where s.shipmentId = :id")
	UUID findGroupIdById(@Param("id") Long id);

	/** P3-3 묶음에서 지원받을 행 = findOpenRepresentatives 와 같은 규칙 (남은 행 중 번호가 가장 작은 것). 없으면 null */
	@Query("""
			select min(g.shipmentId) from Shipment g
			where g.groupId = :groupId
			  and g.status = com.bootcamp.backend.request.entity.ShipmentStatus.REQUESTED and g.pickupAt > :now
			""")
	Long findOpenIdInGroup(@Param("groupId") UUID groupId, @Param("now") LocalDateTime now);

	/**
	 * P3-3 지원: 요청 행 공유 잠금 (SELECT ... FOR SHARE, 최대 3초 대기).
	 * 지원자끼리는 서로 막지 않고, 선정(P3-4 · FOR UPDATE)은 진행 중 지원 트랜잭션이 끝날 때까지 기다림
	 */
	@Lock(LockModeType.PESSIMISTIC_READ)
	@QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
	@Query("select s from Shipment s where s.shipmentId = :id")
	Optional<Shipment> findByIdForShare(@Param("id") Long id);

	interface GroupCount {
		UUID getGroupId();

		long getTotal();

		long getRemaining();
	}

	/** 수락할 때 같은 요청을 두 기사가 동시에 잡지 못하도록 행 잠금 (SELECT ... FOR UPDATE, 최대 3초 대기) */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
	@Query("select s from Shipment s where s.shipmentId = :id")
	Optional<Shipment> findByIdForUpdate(@Param("id") Long id);
}
