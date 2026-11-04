package com.bootcamp.backend.assignment.repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import com.bootcamp.backend.assignment.entity.Dispatch;
import com.bootcamp.backend.assignment.entity.DispatchStatus;

public interface DispatchRepository extends JpaRepository<Dispatch, Long> {

	/** 요청의 현재 유효한 배차 (CANCELED 가 아닌 행 하나) */
	@EntityGraph(attributePaths = { "driver", "driver.user", "vehicle" })
	Optional<Dispatch> findFirstByShipment_ShipmentIdAndStatusNotOrderByDispatchIdDesc(Long shipmentId,
			DispatchStatus status);

	/** 목록 화면에서 여러 요청의 기사 이름을 한 번에 가져올 때 */
	@EntityGraph(attributePaths = { "driver", "driver.user" })
	List<Dispatch> findByShipment_ShipmentIdInAndStatusNot(Collection<Long> shipmentIds, DispatchStatus status);

	/** 이 차로 진행 중인 배차가 있는지 (미승인 차 인수 전 확인, 로드맵 7단계 2번) */
	boolean existsByVehicle_VehicleIdAndStatusIn(Long vehicleId, Collection<DispatchStatus> statuses);

	// ===== 기사: 내 운송 =====
	@EntityGraph(attributePaths = { "shipment", "shipment.senderCompany", "vehicle" })
	Page<Dispatch> findByDriver_DriverId(Long driverId, Pageable pageable);

	@EntityGraph(attributePaths = { "shipment", "shipment.senderCompany", "vehicle" })
	Page<Dispatch> findByDriver_DriverIdAndStatusIn(Long driverId, Collection<DispatchStatus> statuses,
			Pageable pageable);

	@EntityGraph(attributePaths = { "shipment", "shipment.senderCompany", "vehicle" })
	List<Dispatch> findByDriver_DriverIdAndStatusInOrderByAcceptedAtAsc(Long driverId,
			Collection<DispatchStatus> statuses);

	@EntityGraph(attributePaths = { "shipment", "shipment.senderCompany", "vehicle", "driver", "driver.user" })
	Optional<Dispatch> findWithAllByDispatchId(Long dispatchId);
}
