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
import com.bootcamp.backend.request.entity.Shipment;

import jakarta.persistence.LockModeType;
import jakarta.persistence.QueryHint;

/** 운송 지원서 저장소. 지원 · 철회 · 내 목록은 P3-3, 선정 조회는 P3-4 가 이어서 추가 */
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

	/** 이 요청(묶음이면 같은 묶음 어느 행이든)에 대한 이 기사의 진행 중 지원서. 지원 중복 검사 · 상세 myApplication 이 같이 씀 */
	default Optional<ShipmentApplication> findMyActive(Long driverId, Shipment shipment) {
		return shipment.getGroupId() == null
				? findFirstByShipment_ShipmentIdAndDriver_DriverIdAndStatusIn(shipment.getShipmentId(), driverId, ACTIVE)
				: findFirstByShipment_GroupIdAndDriver_DriverIdAndStatusIn(shipment.getGroupId(), driverId, ACTIVE);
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
}
