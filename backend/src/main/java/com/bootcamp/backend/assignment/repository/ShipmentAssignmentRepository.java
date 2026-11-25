package com.bootcamp.backend.assignment.repository;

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

import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentAssignment;

import jakarta.persistence.LockModeType;
import jakarta.persistence.QueryHint;

/** 배차 저장소 (1차 DispatchRepository) */
public interface ShipmentAssignmentRepository extends JpaRepository<ShipmentAssignment, Long> {
    @EntityGraph(attributePaths = {"driver", "driver.user"})
    Optional<ShipmentAssignment> findFirstByVehicle_VehicleIdAndStatusInOrderByAssignedAtDesc(
        Long vehicleId, Collection<AssignmentStatus> statuses);

	/** 요청의 현재 배차 (REJECTED · CANCELLED 가 아닌 행, 요청당 1건 = ux_assignment_one_active_per_shipment) */
	@EntityGraph(attributePaths = { "driver", "driver.user", "vehicle" })
	Optional<ShipmentAssignment> findFirstByShipment_ShipmentIdAndStatusNotInOrderByShipmentAssignmentIdDesc(
			Long shipmentId, Collection<AssignmentStatus> statuses);

	/** 목록 화면에서 여러 요청의 기사 이름을 한 번에 가져올 때 */
	@EntityGraph(attributePaths = { "driver", "driver.user" })
	List<ShipmentAssignment> findByShipment_ShipmentIdInAndStatusNotIn(Collection<Long> shipmentIds,
			Collection<AssignmentStatus> statuses);

	/** P3-2 M4: 기사의 진행 중 배차들의 상차 시각 (건수 + 일정 충돌을 쿼리 1번으로). 검사 중인 요청 자신은 뺌 */
	@Query("""
			select s.pickupAt from ShipmentAssignment a join a.shipment s
			where a.driver.driverId = :driverId and a.status in :statuses and s.shipmentId <> :excludeShipmentId
			order by s.pickupAt
			""")
	List<LocalDateTime> findActivePickupTimesOfDriver(@Param("driverId") Long driverId,
			@Param("statuses") Collection<AssignmentStatus> statuses, @Param("excludeShipmentId") Long excludeShipmentId);

	/** P3-2 M4 차량 이중 배차: 후보 차들 중 [from, to] 상차 시각의 진행 중 배차가 있는 차 (기사 무관). 검사 중인 요청 자신은 뺌 */
	@Query("""
			select distinct a.vehicle.vehicleId from ShipmentAssignment a join a.shipment s
			where a.vehicle.vehicleId in :vehicleIds and a.status in :statuses and s.shipmentId <> :excludeShipmentId
			  and s.pickupAt between :from and :to
			""")
	List<Long> findVehicleIdsBookedBetween(@Param("vehicleIds") Collection<Long> vehicleIds,
			@Param("statuses") Collection<AssignmentStatus> statuses, @Param("excludeShipmentId") Long excludeShipmentId,
			@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

	/** 이 차로 진행 중인 배차가 있는지 (미승인 차 인수 전 확인) */
	boolean existsByVehicle_VehicleIdAndStatusIn(Long vehicleId, Collection<AssignmentStatus> statuses);

    boolean existsByShipment_ShipmentIdAndStatusIn(Long shipmentId, Collection<AssignmentStatus> statuses);

	/** P3-1 M5: 이 요청에 이 기사의 배차가 있는지 (REJECTED · CANCELLED 는 빼고 부름 → 공개 상세 열람 권한) */
	boolean existsByShipment_ShipmentIdAndDriver_DriverIdAndStatusNotIn(Long shipmentId, Long driverId,
			Collection<AssignmentStatus> statuses);

	/** 이 회원(기사)에게 이 상태의 배차가 있는지 (탈퇴 S6 차단) */
	boolean existsByDriver_User_UserIdAndStatusIn(Long userId, Collection<AssignmentStatus> statuses);

	/** 영구 정지 거절 안내용: 이 기사의 배차 중 해당 상태인 것 (번호 순) */
	List<ShipmentAssignment> findByDriver_User_UserIdAndStatusInOrderByShipmentAssignmentIdAsc(Long userId, Collection<AssignmentStatus> statuses);

	// ===== 기사: 내 운송 =====
	@EntityGraph(attributePaths = { "shipment", "shipment.senderCompany", "vehicle" })
	Page<ShipmentAssignment> findByDriver_DriverId(Long driverId, Pageable pageable);

	@EntityGraph(attributePaths = { "shipment", "shipment.senderCompany", "vehicle" })
	Page<ShipmentAssignment> findByDriver_DriverIdAndStatusIn(Long driverId, Collection<AssignmentStatus> statuses,
			Pageable pageable);

	@EntityGraph(attributePaths = { "shipment", "shipment.senderCompany", "vehicle" })
	@Query("select a from ShipmentAssignment a where a.driver.driverId=:driverId and a.status in :statuses order by a.assignedAt asc,a.shipmentAssignmentId asc")
	List<ShipmentAssignment> findByDriver_DriverIdAndStatusInOrderByAssignedAtAsc(@Param("driverId") Long driverId,
			@Param("statuses") Collection<AssignmentStatus> statuses);

	@EntityGraph(attributePaths = { "shipment", "shipment.senderCompany", "vehicle", "driver", "driver.user" })
	Optional<ShipmentAssignment> findWithAllByShipmentAssignmentId(Long shipmentAssignmentId);

	// ===== P3-5 기사 수락 · 거절 =====

	/** 배차의 요청 행 · 묶음 값 (잠글 행 찾기용) */
	interface DecisionRef {
		Long getShipmentId();

		UUID getGroupId();
	}

	/**
	 * 수락 · 거절 첫 단계: 내 배차(기사 = userId)일 때만 값 조회. 남의 것 · 없는 번호는 비어 있음 → 404.
	 * 엔티티를 읽지 않음 (잠그기 전에 읽어 두면 뒤의 잠금 조회가 영속성 컨텍스트의 옛 값을 돌려주므로)
	 */
	@Query("""
			select s.shipmentId as shipmentId, s.groupId as groupId
			from ShipmentAssignment a join a.shipment s
			where a.shipmentAssignmentId = :id and a.driver.user.userId = :userId
			""")
	Optional<DecisionRef> findDecisionRef(@Param("id") Long id, @Param("userId") Long userId);

	/** 10번 #16 자동 만료: 기사와 상관없이 배차의 요청 · 묶음 (잠그기 전, 엔티티를 읽지 않음) */
	@Query("""
			select s.shipmentId as shipmentId, s.groupId as groupId
			from ShipmentAssignment a join a.shipment s
			where a.shipmentAssignmentId = :id
			""")
	Optional<DecisionRef> findExpiryRef(@Param("id") Long id);

	/** 10번 #16 자동 만료 후보 (기한은 저장하지 않으므로 넓게 고르고 서비스가 기한으로 거름) */
	interface ExpiryCandidate {
		Long getShipmentAssignmentId();

		LocalDateTime getAssignedAt();

		LocalDateTime getPickupAt();
	}

	/**
	 * 기한(≥ 배차 + 30분, 단 상차 시각으로 깎임)이 지났을 수 있는 PENDING:
	 * 배차된 지 30분이 지났거나(assignedBefore = 지금 − 30분) 상차 시각이 지난 행
	 */
	@Query("""
			select a.shipmentAssignmentId as shipmentAssignmentId, a.assignedAt as assignedAt, s.pickupAt as pickupAt
			from ShipmentAssignment a join a.shipment s
			where a.status = :status and (a.assignedAt <= :assignedBefore or s.pickupAt <= :now)
			order by a.shipmentAssignmentId
			""")
	List<ExpiryCandidate> findExpiryCandidates(@Param("status") AssignmentStatus status,
			@Param("assignedBefore") LocalDateTime assignedBefore, @Param("now") LocalDateTime now);

	/** 수락 · 거절: 배차 행 잠금 (요청 행을 잠근 뒤에 부름 → 잠근 뒤 다시 PENDING 인지 확인) */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
	@Query("select a from ShipmentAssignment a where a.shipmentAssignmentId = :id")
	Optional<ShipmentAssignment> findByIdForUpdate(@Param("id") Long id);

	/** 지원서별 배차 (기사 화면의 SELECTED 지원서 → 배차 번호 · 상태). statuses = 뺄 상태 (REJECTED · CANCELLED) */
	List<ShipmentAssignment> findByShipmentApplication_ShipmentApplicationIdInAndStatusNotIn(
			Collection<Long> shipmentApplicationIds, Collection<AssignmentStatus> statuses);
}
