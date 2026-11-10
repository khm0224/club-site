package com.bootcamp.backend.request.repository;

import org.springframework.data.jpa.repository.JpaRepository;

import com.bootcamp.backend.request.entity.ShipmentStop;

public interface ShipmentStopRepository extends JpaRepository<ShipmentStop, Long> {
}