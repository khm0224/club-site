package com.bootcamp.backend.request.repository;

import org.springframework.data.jpa.repository.JpaRepository;

import com.bootcamp.backend.request.entity.ShipmentCargoItem;

public interface ShipmentCargoItemRepository extends JpaRepository<ShipmentCargoItem, Long> {
}