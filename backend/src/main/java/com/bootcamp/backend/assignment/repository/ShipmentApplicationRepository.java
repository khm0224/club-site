package com.bootcamp.backend.assignment.repository;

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

import com.bootcamp.backend.assignment.entity.ShipmentApplication;
import com.bootcamp.backend.assignment.entity.ShipmentApplicationStatus;
import com.bootcamp.backend.request.entity.RequestType;
import com.bootcamp.backend.request.entity.Shipment;

import jakarta.persistence.LockModeType;
import jakarta.persistence.QueryHint;

/** 운송 지원서 저장소. 지원 · 철회 · 내 목록은 P3-3, 화주 지원자 목록 · 선정 · 거절은 P3-4 */
public interface ShipmentApplicationRepository extends JpaRepository<ShipmentApplication, Long> {

	/** 이 회원(기사)의 지원서 중 이 상태 (탈퇴 S6: 검토 중 지원서 철회) */
	List<ShipmentApplication> findByDriver_User_UserIdAndStatus(Long userId, ShipmentApplicationStatus status);

	// ===== P3-3 지원 =====

	/** 이 요청 행에 이 기사의 지원서 (statuses = 진행 중 PENDING · SELECTED). 묶음 아닌 요청의 중복 검사 · 상세 */
	Optional<ShipmentApplication> findFirstByShipment_ShipmentIdAndDriver_DriverIdAndStatusIn(Long shipmentId,
			Long driverId, Collection<ShipmentApplicationStatus> statuses);

	/** 같은 묶음(group_id) 어느 행이든 이 기사의 지원서 (statuses = 진행 중). 묶음 요청의 중복 검사 · 상세 */
	Optional<ShipmentApplication> findFirstByShipment_GroupIdAndDriver_DriverIdAndStatusIn(UUID groupId,
			Long driverId, Collection<ShipmentApplicationStatus> statuses);

	/** 진행 중 지원서 상태 (ux_application_one_active 와 같은 목록) */
	List<ShipmentApplicationStatus> ACTIVE = List.of(ShipmentApplicationStatus.PENDING,
			ShipmentApplicationStatus.SELECTED);

	/** 같은 조건의 묶음만 지원서를 공유합니다. 지정 차량 등 계획이 다르면 해당 요청만 조회합니다. */
	default Optional<ShipmentApplication> findMyActive(Long driverId, Shipment shipment, boolean separatePlans) {
		return shipment.getGroupId() == null || separatePlans
				? findFirstByShipment_ShipmentIdAndDriver_DriverIdAndStatusIn(shipment.getShipmentId(), driverId, ACTIVE)
				: findFirstByShipment_GroupIdAndDriver_DriverIdAndStatusIn(shipment.getGroupId(), driverId, ACTIVE);
	}

	/** P3-5b 직접 배차: 이 요청(묶음이면 같은 묶음 어느 행이든)에 이 기사의 검토 중(PENDING) 지원서 → 지원자 목록에서 선정하라고 409 */
	default Optional<ShipmentApplication> findPendingOf(Long driverId, Shipment shipment, boolean separatePlans) {
		List<ShipmentApplicationStatus> pending = List.of(ShipmentApplicationStatus.PENDING);
		return shipment.getGroupId() == null || separatePlans
				? findFirstByShipment_ShipmentIdAndDriver_DriverIdAndStatusIn(shipment.getShipmentId(), driverId, pending)
				: findFirstByShipment_GroupIdAndDriver_DriverIdAndStatusIn(shipment.getGroupId(), driverId, pending);
	}

	/** 이 요청 행에 이 기사가 낸 지원서 전체 (철회 · 거절 · 취소 포함) — 재지원 10번 제한 (10번 결정 #4) */
	long countByShipment_ShipmentIdAndDriver_DriverId(Long shipmentId, Long driverId);

	/** 철회: 내 지원서만 잠금 (남의 것은 없는 것과 같게 → 404, 잠그지도 않음) */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
	@Query("select a from ShipmentApplication a where a.shipmentApplicationId = :id and a.driver.user.userId = :userId")
	Optional<ShipmentApplication> findMineForUpdate(@Param("id") Long id, @Param("userId") Long userId);

	/** 내 지원 목록 (정렬은 Pageable: 지원 시각 · 번호 최신순) */
	@EntityGraph(attributePaths = { "shipment", "vehicle" })
	Page<ShipmentApplication> findByDriver_DriverId(Long driverId, Pageable pageable);

	@EntityGraph(attributePaths = { "shipment", "vehicle" })
	Page<ShipmentApplication> findByDriver_DriverIdAndStatus(Long driverId, ShipmentApplicationStatus status,
			Pageable pageable);

	// ===== P3-4 화주 지원자 목록 · 선정 · 거절 =====

	/** 지원서의 요청 · 화주 · 기사 값 (권한 확인 · 잠글 행 찾기용) */
	interface ReviewRef {
		Long getShipmentId();

		UUID getGroupId();

		RequestType getRequestType();

		Long getSenderUserId();

		Long getSenderCompanyId();

		Long getDriverUserId();
	}

	/**
	 * 선정 · 거절 첫 단계: 엔티티를 읽지 않는 값 조회.
	 * (요청 · 지원서 · 기사 엔티티를 잠그기 전에 읽어 두면 뒤의 잠금 조회가 영속성 컨텍스트의 옛 값을 돌려주므로)
	 */
	@Query("""
			select s.shipmentId as shipmentId, s.groupId as groupId, s.requestType as requestType,
			       s.senderUser.userId as senderUserId, sc.companyId as senderCompanyId, u.userId as driverUserId
			from ShipmentApplication a join a.shipment s left join s.senderCompany sc join a.driver d join d.user u
			where a.shipmentApplicationId = :id
			""")
	Optional<ReviewRef> findReviewRef(@Param("id") Long id);

	/** 선정 · 거절: 지원서 행 잠금 (철회 findMineForUpdate 와 같은 행 잠금 → 둘 중 하나만 통과) */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
	@Query("select a from ShipmentApplication a where a.shipmentApplicationId = :id")
	Optional<ShipmentApplication> findByIdForUpdate(@Param("id") Long id);

	/** 지원자 목록: 이 요청 행의 지원서 전부 (상태 · 정렬은 서비스가) */
	@EntityGraph(attributePaths = { "shipment", "driver", "driver.user", "vehicle" })
	List<ShipmentApplication> findByShipment_ShipmentId(Long shipmentId);

	/** 지원자 목록: 같은 묶음 모든 행의 지원서 */
	@EntityGraph(attributePaths = { "shipment", "driver", "driver.user", "vehicle" })
	List<ShipmentApplication> findByShipment_GroupId(UUID groupId);

	/** 자동 거절 대상 (단독 요청): 이 행의 나머지 PENDING 지원서를 잠금. 그사이 철회 · 거절된 행은 잠금 뒤 다시 걸러짐 */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
	@Query("""
			select a from ShipmentApplication a
			where a.shipment.shipmentId = :shipmentId and a.shipmentApplicationId <> :exceptId
			  and a.status = com.bootcamp.backend.assignment.entity.ShipmentApplicationStatus.PENDING
			order by a.shipmentApplicationId
			""")
	List<ShipmentApplication> findOtherPendingForUpdate(@Param("shipmentId") Long shipmentId,
			@Param("exceptId") Long exceptId);

	/**
	 * 자동 거절 대상 (묶음): 묶음 모든 행의 나머지 PENDING 지원서를 잠금.
	 * 행 조건은 하위 쿼리로 (조인하면 FOR UPDATE 가 shipments 행까지 잠가 지원 트랜잭션의 FOR SHARE 와 교착될 수 있음)
	 */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
	@Query("""
			select a from ShipmentApplication a
			where a.shipment.shipmentId in (select g.shipmentId from Shipment g where g.groupId = :groupId)
			  and a.shipmentApplicationId <> :exceptId
			  and a.status = com.bootcamp.backend.assignment.entity.ShipmentApplicationStatus.PENDING
			order by a.shipmentApplicationId
			""")
	List<ShipmentApplication> findOtherPendingInGroupForUpdate(@Param("groupId") UUID groupId,
			@Param("exceptId") Long exceptId);
}
