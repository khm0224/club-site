package com.bootcamp.backend.request.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.bootcamp.backend.request.entity.ShipmentStop;

public interface ShipmentStopRepository extends JpaRepository<ShipmentStop, Long> {

	/** 요청의 경유지 (순서대로) */
	List<ShipmentStop> findByShipment_ShipmentIdOrderBySeq(Long shipmentId);
}
