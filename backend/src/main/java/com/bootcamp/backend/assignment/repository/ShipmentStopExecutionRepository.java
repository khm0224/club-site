package com.bootcamp.backend.assignment.repository;

import java.util.List;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import com.bootcamp.backend.assignment.entity.ShipmentStopExecution;

/** 배차별 지점 진행 (P4-4) */
public interface ShipmentStopExecutionRepository extends JpaRepository<ShipmentStopExecution, Long> {

	/** 한 배차의 지점 진행 전체 (경유지도 함께 → 지점마다 추가 쿼리 없음). 순서는 서비스에서 PICKUP → STOP(seq) → DELIVERY 로 정렬 */
	@EntityGraph(attributePaths = { "stop" })
	List<ShipmentStopExecution> findByShipmentAssignment_ShipmentAssignmentId(Long shipmentAssignmentId);

	boolean existsByShipmentAssignment_ShipmentAssignmentId(Long shipmentAssignmentId);
}
