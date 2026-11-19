package com.bootcamp.backend.report.repository;

import org.springframework.data.jpa.repository.JpaRepository;

import com.bootcamp.backend.report.entity.UserSanction;

/** 제재 (3차 C1) */
public interface UserSanctionRepository extends JpaRepository<UserSanction, Long> {

	/** 이 사람이 받은 제재 수 (취소된 것 포함, 관리자 상세에서 "지난 제재") */
	long countByUser_UserId(Long userId);
}
