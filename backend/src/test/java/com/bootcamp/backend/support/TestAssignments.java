package com.bootcamp.backend.support;

import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentApplication;
import com.bootcamp.backend.assignment.service.AssignmentCreator;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.vehicle.entity.Vehicle;

import jakarta.persistence.EntityManager;

/**
 * 테스트 준비용 배차 만들기: 실제 배차 생성 함수(AssignmentCreator)를 그대로 부름 (요청 ASSIGNED + 이력 2행).
 * 잠금 · 조건 검사는 하지 않으므로 화면 흐름이 아니라 "이 상태의 배차가 있다" 를 만들 때만 씀.
 * 트랜잭션 안에서 불러야 함 (AssignmentCreator 는 Propagation.MANDATORY).
 * applicationIdOrNull = SELECTED(차량 지정)로 만들어 둔 지원서 (같은 요청 · 기사 · 차량), null 이면 회사 직접 배차 모양.
 */
public final class TestAssignments {

	private TestAssignments() {
	}

	public static long create(EntityManager em, AssignmentCreator creator, long shipmentId, long driverId,
			long vehicleId, Long applicationIdOrNull, long assignedByUserId, AssignmentStatus initial) {
		Shipment shipment = em.find(Shipment.class, shipmentId);
		Driver driver = em.find(Driver.class, driverId);
		Vehicle vehicle = em.find(Vehicle.class, vehicleId);
		ShipmentApplication application = applicationIdOrNull == null ? null
				: em.find(ShipmentApplication.class, applicationIdOrNull);
		long id = creator.create(shipment, driver, vehicle, application, assignedByUserId, initial)
				.getShipmentAssignmentId();
		em.flush();
		return id;
	}
}
