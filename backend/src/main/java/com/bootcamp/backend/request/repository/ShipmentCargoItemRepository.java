package com.bootcamp.backend.request.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.bootcamp.backend.request.entity.ShipmentCargoItem;

public interface ShipmentCargoItemRepository extends JpaRepository<ShipmentCargoItem, Long> {

	/** 요청의 화물 항목 (경유지 연결까지 같이 읽음) */
	@Query("""
			select i from ShipmentCargoItem i left join fetch i.pickupStop left join fetch i.deliveryStop
			where i.shipment.shipmentId = :shipmentId order by i.cargoItemId
			""")
	List<ShipmentCargoItem> findByShipmentId(@Param("shipmentId") Long shipmentId);
}
