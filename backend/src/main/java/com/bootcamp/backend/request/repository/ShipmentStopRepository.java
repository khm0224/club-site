package com.bootcamp.backend.request.repository;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.bootcamp.backend.request.entity.ShipmentStop;

public interface ShipmentStopRepository extends JpaRepository<ShipmentStop, Long> {
	List<ShipmentStop> findByShipment_ShipmentIdOrderBySeqAsc(Long shipmentId);
	/** 목록 한 페이지의 경유지 수를 한 번에 집계합니다. 요청마다 개별 조회하는 N+1을 피합니다. */
	@Query("""
			select stop.shipment.shipmentId as shipmentId, count(stop) as stopCount
			from ShipmentStop stop where stop.shipment.shipmentId in :shipmentIds
			group by stop.shipment.shipmentId
			""")
	List<StopCount> countByShipmentIds(@Param("shipmentIds") Collection<Long> shipmentIds);

	interface StopCount {
		Long getShipmentId();
		long getStopCount();
	}

	/** 요청의 경유지 (순서대로) */
	List<ShipmentStop> findByShipment_ShipmentIdOrderBySeq(Long shipmentId);
}
