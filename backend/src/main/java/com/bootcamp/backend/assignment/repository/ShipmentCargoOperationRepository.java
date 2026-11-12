package com.bootcamp.backend.assignment.repository;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.bootcamp.backend.assignment.entity.ShipmentCargoOperation;

/** 지점별 실제 상 · 하차 기록 (P4-4) */
public interface ShipmentCargoOperationRepository extends JpaRepository<ShipmentCargoOperation, Long> {

	List<ShipmentCargoOperation> findByStopExecution_StopExecutionIdIn(Collection<Long> stopExecutionIds);
}
