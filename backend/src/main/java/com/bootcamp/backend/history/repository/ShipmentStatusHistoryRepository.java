package com.bootcamp.backend.history.repository;

import java.util.List;

import org.springframework.data.repository.Repository;

import com.bootcamp.backend.history.entity.ShipmentStatusHistory;

/**
 * 상태 이력 저장소. 추가 · 조회만 (JpaRepository 가 아니라 Repository 를 상속 → delete · saveAll 등이 없음, 4-2 B1).
 * 운영 DB 에서는 앱 계정의 UPDATE · DELETE 권한도 회수.
 */
public interface ShipmentStatusHistoryRepository extends Repository<ShipmentStatusHistory, Long> {

	ShipmentStatusHistory save(ShipmentStatusHistory history);

	/** 요청 상세 화면의 진행 기록 (요청 · 배차 이력 모두, 시간 순) */
	List<ShipmentStatusHistory> findByShipment_ShipmentIdOrderByChangedAtAscHistoryIdAsc(Long shipmentId);
}
