package com.bootcamp.backend.user.repository;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.bootcamp.backend.user.entity.Driver;

public interface DriverRepository extends JpaRepository<Driver, Long> {

	Optional<Driver> findByUser_UserId(Long userId);
}
