package com.bootcamp.backend.user.repository;

import org.springframework.data.jpa.repository.JpaRepository;

import com.bootcamp.backend.user.entity.Company;

public interface CompanyRepository extends JpaRepository<Company, Long> {

	boolean existsByBusinessNumber(String businessNumber);
}
