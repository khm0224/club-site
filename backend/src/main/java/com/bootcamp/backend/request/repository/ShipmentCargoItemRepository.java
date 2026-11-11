package com.bootcamp.backend.request.repository;

import java.util.List;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import com.bootcamp.backend.request.entity.ShipmentCargoItem;

public interface ShipmentCargoItemRepository extends JpaRepository<ShipmentCargoItem, Long> {
	/** 상세 표의 상·하차 지점도 함께 조회해 화물별 추가 쿼리를 방지합니다. */
	@EntityGraph(attributePaths = {"pickupStop", "deliveryStop"})
	List<ShipmentCargoItem> findByShipment_ShipmentIdOrderByCargoItemIdAsc(Long shipmentId);
}
