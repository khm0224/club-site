package com.bootcamp.backend.assignment.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.bootcamp.backend.assignment.entity.ShipmentApplication;
import com.bootcamp.backend.assignment.entity.ShipmentApplicationStatus;

/** 운송 지원서 저장소. 지원 · 선정 조회는 P3 가 이어서 추가 */
public interface ShipmentApplicationRepository extends JpaRepository<ShipmentApplication, Long> {

	/** 이 회원(기사)의 지원서 중 이 상태 (탈퇴 S6: 검토 중 지원서 철회) */
	List<ShipmentApplication> findByDriver_User_UserIdAndStatus(Long userId, ShipmentApplicationStatus status);
}
