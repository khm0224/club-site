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
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.QueryHints;
import org.springframework.data.repository.query.Param;

import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;

import jakarta.persistence.LockModeType;
import jakarta.persistence.QueryHint;

public interface ShipmentRepository extends JpaRepository<Shipment, Long>, JpaSpecificationExecutor<Shipment> {

	// ===== 회사: 내 요청 =====
	Page<Shipment> findBySenderUser_UserId(Long userId, Pageable pageable);

	/** 묶음 전환은 현재 화주 소유의 요청만 반환합니다. */
	List<Shipment> findByGroupIdAndSenderUser_UserIdOrderByShipmentIdAsc(UUID groupId, Long userId);

    String DIFFERENT_PLAN = "(mixed.vehicleProvisionType is distinct from s.vehicleProvisionType"
        + " or mixed.distanceKm is distinct from s.distanceKm or mixed.estimatedFare is distinct from s.estimatedFare"
        + " or mixed.cargoWeightKg is distinct from s.cargoWeightKg or mixed.cargoQuantity <> s.cargoQuantity"
        + " or mixed.requiredTonnage is distinct from s.requiredTonnage or mixed.requiredVehicleType is distinct from s.requiredVehicleType"
        + " or mixed.tripType is distinct from s.tripType or mixed.pickupAddress is distinct from s.pickupAddress"
        + " or mixed.deliveryAddress is distinct from s.deliveryAddress or mixed.pickupAt is distinct from s.pickupAt"
        + " or mixed.deliveryDueAt is distinct from s.deliveryDueAt"
        + " or (select r.vehicleId from CompanyVehicleReservationView r where r.shipmentId = mixed.shipmentId)"
        + " is distinct from (select r.vehicleId from CompanyVehicleReservationView r where r.shipmentId = s.shipmentId)"
        + " or exists (select p.stopId from ShipmentStop p where p.shipment = mixed and not exists"
        + " (select q.stopId from ShipmentStop q where q.shipment = s and q.seq = p.seq and q.address = p.address and q.stopType = p.stopType))"
        + " or exists (select p.stopId from ShipmentStop p where p.shipment = s and not exists"
        + " (select q.stopId from ShipmentStop q where q.shipment = mixed and q.seq = p.seq and q.address = p.address and q.stopType = p.stopType)))";

    @Query("select count(s) from Shipment s, Shipment mixed where s.groupId = :groupId and mixed.groupId = s.groupId and " + DIFFERENT_PLAN)
    long countDifferentPlans(@Param("groupId") UUID groupId);

    default boolean hasDistinctPlans(UUID groupId) {
        return groupId != null && countDifferentPlans(groupId) > 0;
    }

    @Query("select s.shipmentId from Shipment s where s.status = com.bootcamp.backend.request.entity.ShipmentStatus.REQUESTED and s.pickupAt <= :now order by s.shipmentId")
    List<Long> findRecruitmentDeadlineIds(@Param("now") LocalDateTime now);

	Page<Shipment> findBySenderUser_UserIdAndStatus(Long userId, ShipmentStatus status, Pageable pageable);

	long countBySenderUser_UserIdAndStatus(Long userId, ShipmentStatus status);

	/** 이 화주에게 이 상태의 요청이 있는지 (탈퇴 S6 차단) */
	boolean existsBySenderUser_UserIdAndStatusIn(Long userId, Collection<ShipmentStatus> statuses);

	/** 영구 정지 거절 안내용: 이 사람이 올린 요청 중 해당 상태인 것 (번호 순) */
	List<Shipment> findBySenderUser_UserIdAndStatusInOrderByShipmentIdAsc(Long userId, Collection<ShipmentStatus> statuses);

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
	 * → 조건이 같은 묶음은 대표 1행. 차량 제공·지정 차량·경로·화물·운임·일정이 다른 묶음은 각 행을 노출합니다.
	 * P6 차단 (B5): 보는 기사(viewerUserId)와 화주 사이에 진행 중 차단이 있으면(어느 쪽이 차단했든) 빠짐.
	 *   where 와 countQuery 에 같은 조건. Java 에서 결과를 걸러 내면 쪽 크기 · 전체 건수가 틀어지므로 쿼리 안에서 거름.
	 *   viewerUserId 가 null 이면 비교가 모두 거짓 → 거르지 않음.
	 * 3차 C1 일시 정지: 화주가 지금 일시 정지 중이면(취소 안 됨, 시작 ≤ 지금 < 끝) 그 화주가 올려 둔 공고는 빠짐 (정지가 풀리면 다시 나타남).
	 *   이미 배차받은 기사의 운송에는 영향 없음 (여기는 공개 목록뿐)
	 * 공개 목록 (P5-4): 배차 대기(REQUESTED)이면서, 정기 운송 우선 기사에게 제안 중(PENDING · 기한 전)인 요청은 뺀 것.
	 * 제안이 거절 · 만료되면 (또는 기한이 지나면) 자동으로 목록에 나타남.
	 * 정기 회차는 늘 묶음이고 제안은 순번 1(묶음의 가장 작은 번호)에 걸리므로, 대표 행(min)도 제안 걸린 행을 빼고 고름
	 * → 제안 걸린 행 때문에 묶음 전체가 숨지 않음 (findOpenIdInGroup 의 첫째 선택과 같은 규칙)
	 */
	@EntityGraph(attributePaths = "senderCompany")
	@Query(value = """
			select s from Shipment s
			where s.status = com.bootcamp.backend.request.entity.ShipmentStatus.REQUESTED and s.pickupAt > :now
              and (s.paymentStatus is null or s.paymentStatus <> com.bootcamp.backend.request.entity.PaymentStatus.WAITING)
              and (:waitingOnly = false or s.requestedAt <= :boostBefore)
              and (:urgentOnly = false or s.urgent = true or s.pickupAt <= :urgentBefore)
			  and (s.groupId is null or exists (select mixed.shipmentId from Shipment mixed where mixed.groupId = s.groupId and
            """ + DIFFERENT_PLAN + """
            ) or s.shipmentId = (
			    select min(g.shipmentId) from Shipment g
			    where g.groupId = s.groupId
			      and g.status = com.bootcamp.backend.request.entity.ShipmentStatus.REQUESTED and g.pickupAt > :now
			      and not exists (
			        select 1 from RecurringShipmentOffer po
			        where po.shipment = g
			          and po.status = com.bootcamp.backend.recurring.entity.RecurringOfferStatus.PENDING
			          and po.expiresAt > :now)))
			  and not exists (
			    select 1 from UserBlock ub
			    where ub.releasedAt is null
			      and ((ub.blockerUser.userId = :viewerUserId and ub.blockedUser = s.senderUser)
			        or (ub.blockedUser.userId = :viewerUserId and ub.blockerUser = s.senderUser)))
			  and not exists (
			    select 1 from UserSanction us
			    where us.user = s.senderUser
			      and us.sanctionType = com.bootcamp.backend.report.entity.SanctionType.SUSPENSION
			      and us.revokedAt is null and us.startsAt <= :now and us.endsAt > :now)
			  and not exists (
			    select 1 from RecurringShipmentOffer o
			    where o.shipment = s
			      and o.status = com.bootcamp.backend.recurring.entity.RecurringOfferStatus.PENDING
			      and o.expiresAt > :now)
			order by case when :latestOrder = false and :waitingOnly = false and (s.urgent = true or s.pickupAt <= :urgentBefore) then 0 else 1 end asc,
              case when :latestOrder = true then
                case when s.requestedAt <= :boostBefore
                       and (s.urgent = true or s.pickupAt <= :urgentBefore)
                  then case
                    when s.urgent = true
                      or timestampadd(minute, :boostAfterMinutes, s.requestedAt) >= timestampadd(hour, -12, s.pickupAt)
                    then timestampadd(minute, :boostAfterMinutes, s.requestedAt)
                    else timestampadd(hour, -12, s.pickupAt)
                  end
                  else s.requestedAt end
              end desc
			""", countQuery = """
			select count(s) from Shipment s
			where s.status = com.bootcamp.backend.request.entity.ShipmentStatus.REQUESTED and s.pickupAt > :now
              and (s.paymentStatus is null or s.paymentStatus <> com.bootcamp.backend.request.entity.PaymentStatus.WAITING)
              and (:waitingOnly = false or s.requestedAt <= :boostBefore)
              and (:urgentOnly = false or s.urgent = true or s.pickupAt <= :urgentBefore)
			  and (s.groupId is null or exists (select mixed.shipmentId from Shipment mixed where mixed.groupId = s.groupId and
            """ + DIFFERENT_PLAN + """
            ) or s.shipmentId = (
			    select min(g.shipmentId) from Shipment g
			    where g.groupId = s.groupId
			      and g.status = com.bootcamp.backend.request.entity.ShipmentStatus.REQUESTED and g.pickupAt > :now
			      and not exists (
			        select 1 from RecurringShipmentOffer po
			        where po.shipment = g
			          and po.status = com.bootcamp.backend.recurring.entity.RecurringOfferStatus.PENDING
			          and po.expiresAt > :now)))
			  and not exists (
			    select 1 from UserBlock ub
			    where ub.releasedAt is null
			      and ((ub.blockerUser.userId = :viewerUserId and ub.blockedUser = s.senderUser)
			        or (ub.blockedUser.userId = :viewerUserId and ub.blockerUser = s.senderUser)))
			  and not exists (
			    select 1 from UserSanction us
			    where us.user = s.senderUser
			      and us.sanctionType = com.bootcamp.backend.report.entity.SanctionType.SUSPENSION
			      and us.revokedAt is null and us.startsAt <= :now and us.endsAt > :now)
			  and not exists (
			    select 1 from RecurringShipmentOffer o
			    where o.shipment = s
			      and o.status = com.bootcamp.backend.recurring.entity.RecurringOfferStatus.PENDING
			      and o.expiresAt > :now)
			""")
	Page<Shipment> findOpenRepresentatives(@Param("now") LocalDateTime now,
			@Param("viewerUserId") Long viewerUserId, @Param("urgentBefore") LocalDateTime urgentBefore,
			@Param("boostBefore") LocalDateTime boostBefore, @Param("waitingOnly") boolean waitingOnly, @Param("urgentOnly") boolean urgentOnly, @Param("latestOrder") boolean latestOrder,
			@Param("boostAfterMinutes") int boostAfterMinutes, Pageable pageable);

	/**
	 * 오래 기다리는 요청 알림 대상 (화주에게 "기사 목록 위쪽에 노출 중"이라고 알림): 등록한 지 boostBefore 이전이고 windowStart 이후(= 방금 위로 올라간 것)이며
	 * 아직 기사가 없고(REQUESTED) 상차 전인 요청. 이미 같은 알림을 받은 요청 · 정지된 화주 · 정기 우선 제안 중인 요청은 뺌 (기사 목록과 같은 기준).
	 * 묶음은 기사 목록과 같은 기준의 대표 행(정기 제안 중이 아닌 행 중 번호가 가장 작은 것) 하나만, 그리고 묶음 안의 어느 행이든 이미 알림을 받았으면 다시 보내지 않음
 * (대표 행이 바뀌어도 같은 알림이 반복되지 않게). 중복 방지는 알림 기록(user · 제목 · 요청 또는 같은 묶음)으로 함 — 새 DB 칸 없음
	 */
	@Query("""
			select s from Shipment s
			where s.status = com.bootcamp.backend.request.entity.ShipmentStatus.REQUESTED and s.pickupAt > :now
			  and (s.paymentStatus is null or s.paymentStatus <> com.bootcamp.backend.request.entity.PaymentStatus.WAITING)
			  and s.requestedAt <= :boostBefore and s.requestedAt > :windowStart
			  and (s.groupId is null or s.shipmentId = (
			    select min(g.shipmentId) from Shipment g
			    where g.groupId = s.groupId
			      and g.status = com.bootcamp.backend.request.entity.ShipmentStatus.REQUESTED and g.pickupAt > :now
			      and not exists (
			        select 1 from RecurringShipmentOffer po
			        where po.shipment = g
			          and po.status = com.bootcamp.backend.recurring.entity.RecurringOfferStatus.PENDING
			          and po.expiresAt > :now)))
			  and not exists (
			    select 1 from UserSanction us
			    where us.user = s.senderUser
			      and us.sanctionType = com.bootcamp.backend.report.entity.SanctionType.SUSPENSION
			      and us.revokedAt is null and us.startsAt <= :now and us.endsAt > :now)
			  and not exists (
			    select 1 from RecurringShipmentOffer o
			    where o.shipment = s
			      and o.status = com.bootcamp.backend.recurring.entity.RecurringOfferStatus.PENDING
			      and o.expiresAt > :now)
			  and not exists (
			    select 1 from com.bootcamp.backend.notification.entity.Notification n
			    where n.user = s.senderUser and n.title = :title
			      and (n.shipment = s or (s.groupId is not null and n.shipment.groupId = s.groupId)))
			order by s.shipmentId
			""")
	@EntityGraph(attributePaths = "senderUser")
	List<Shipment> findWaitingForNotice(@Param("now") LocalDateTime now, @Param("boostBefore") LocalDateTime boostBefore,
			@Param("windowStart") LocalDateTime windowStart, @Param("title") String title);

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

	/**
	 * P3-3 묶음에서 지원 · 선정 · 직접 배차가 쓸 행 = findOpenRepresentatives 와 같은 규칙 (남은 행 중 번호가 가장 작은 것).
	 * P5-4: 정기 우선 제안이 걸린(PENDING · 기한 전) 행은 뒤로 — 제안 없는 남은 행이 있으면 그중 가장 작은 행,
	 * 남은 행이 모두 제안 걸린 행이면 그 행 (부르는 쪽의 제안 검사가 409). 남은 행이 없으면 null.
	 * (자동 거절의 "남은 행이 있나"도 이 함수: 제안 걸린 행은 기한이 지나면 다시 열릴 수 있어 남은 행으로 셈)
	 */
	default Long findOpenIdInGroup(UUID groupId, LocalDateTime now) {
		Long free = findOpenIdInGroupWithoutOffer(groupId, now);
		return free != null ? free : findAnyOpenIdInGroup(groupId, now);
	}

	/** 남은 행 중 제안 걸린 행을 뺀 가장 작은 번호 (findOpenIdInGroup 의 첫째 선택) */
	@Query("""
			select min(g.shipmentId) from Shipment g
			where g.groupId = :groupId
			  and g.status = com.bootcamp.backend.request.entity.ShipmentStatus.REQUESTED and g.pickupAt > :now
			  and not exists (
			    select 1 from RecurringShipmentOffer o
			    where o.shipment = g
			      and o.status = com.bootcamp.backend.recurring.entity.RecurringOfferStatus.PENDING
			      and o.expiresAt > :now)
			""")
	Long findOpenIdInGroupWithoutOffer(@Param("groupId") UUID groupId, @Param("now") LocalDateTime now);

	/** 남은 행 중 가장 작은 번호 (제안 여부 무관) */
	@Query("""
			select min(g.shipmentId) from Shipment g
			where g.groupId = :groupId
			  and g.status = com.bootcamp.backend.request.entity.ShipmentStatus.REQUESTED and g.pickupAt > :now
			""")
	Long findAnyOpenIdInGroup(@Param("groupId") UUID groupId, @Param("now") LocalDateTime now);

	/**
	 * P3-4 묶음 잠금 기준 행: 같은 group_id 에서 번호가 가장 작은 행 (상태 무관 → 묶음이 끝날 때까지 바뀌지 않음).
	 * 선정은 이 행을 먼저 FOR UPDATE 로 잠가 같은 묶음의 선정끼리 차례로 처리 → "남은 행이 없으면 나머지 거절"(10번 #2)이 엇갈리지 않게.
	 * P3-5 기사 거절 · P3-6 배차 취소(기사 · 회사, AssignmentDecisionServiceImpl.endAndReopen)도 이 기준 행을 먼저 잠근 뒤
	 * 행을 다시 엶 (기준 행 → 대상 행 → 배차 → 지원서). 묶음 행을 다시 REQUESTED 로 여는 코드는 모두 이 순서를 따를 것.
	 */
	@Query("select min(s.shipmentId) from Shipment s where s.groupId = :groupId")
	Long findAnchorIdInGroup(@Param("groupId") UUID groupId);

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

	/** 정기 배송 회차가 만든 요청들을 순번 순서로 잠금 조회 (P5-3: 이미 만든 날을 쉬는 날로 바꿀 때 한 트랜잭션에서 처리) */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select s from Shipment s where s.recurringRunId = :runId order by s.recurringSlotNo")
	List<Shipment> findByRecurringRunIdForUpdate(@Param("runId") Long runId);

	// ===== fee 브랜치: 수금 =====

	/** 관리자 수금 목록: 이 수금 상태인 요청 (취소된 요청 제외), 최신 번호부터 */
	@EntityGraph(attributePaths = { "senderCompany", "senderUser" })
	@Query(value = """
			select s from Shipment s
			where s.paymentStatus = :status and s.status <> com.bootcamp.backend.request.entity.ShipmentStatus.CANCELLED
			order by s.shipmentId desc
			""", countQuery = """
			select count(s) from Shipment s
			where s.paymentStatus = :status and s.status <> com.bootcamp.backend.request.entity.ShipmentStatus.CANCELLED
			""")
	Page<Shipment> findByPaymentStatusForAdmin(@Param("status") com.bootcamp.backend.request.entity.PaymentStatus status,
			Pageable pageable);

	/** 위와 같고 결제 방식 하나만 (관리자 수금: 선불 · 인수증 · 착불을 나눠 봄) */
	@EntityGraph(attributePaths = { "senderCompany", "senderUser" })
	@Query(value = """
			select s from Shipment s
			where s.paymentStatus = :status and s.paymentMethod = :method
			  and s.status <> com.bootcamp.backend.request.entity.ShipmentStatus.CANCELLED
			order by s.shipmentId desc
			""", countQuery = """
			select count(s) from Shipment s
			where s.paymentStatus = :status and s.paymentMethod = :method
			  and s.status <> com.bootcamp.backend.request.entity.ShipmentStatus.CANCELLED
			""")
	Page<Shipment> findByPaymentStatusAndMethodForAdmin(
			@Param("status") com.bootcamp.backend.request.entity.PaymentStatus status,
			@Param("method") com.bootcamp.backend.request.entity.PaymentMethod method, Pageable pageable);

	@Query("""
			select count(s) from Shipment s
			where s.paymentStatus = com.bootcamp.backend.request.entity.PaymentStatus.WAITING
			  and s.status <> com.bootcamp.backend.request.entity.ShipmentStatus.CANCELLED
			""")
	long countWaitingPayments();

	/** 같은 묶음의 행들 (선불은 묶음 전체를 한 번에 입금 확인) */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select s from Shipment s where s.groupId = :groupId order by s.shipmentId")
	List<Shipment> findGroupForUpdate(@Param("groupId") UUID groupId);

	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select s from Shipment s where s.shipmentId = :id")
	Optional<Shipment> findPaymentForUpdate(@Param("id") Long id);

	/** 착불 청구 링크 */
	@EntityGraph(attributePaths = "senderCompany")
	Optional<Shipment> findByPaymentToken(String paymentToken);
}
