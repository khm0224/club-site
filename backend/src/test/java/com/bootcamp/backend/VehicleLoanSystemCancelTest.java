package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDateTime;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.request.service.RequestDeadlineTransition;
import com.bootcamp.backend.support.Ver18SpringTest;
import com.bootcamp.backend.vehicle.service.CompanyVehicleLoanService;

import jakarta.persistence.EntityManager;

/**
 * 시스템이 회사 차량 대여를 취소할 때 (모집 마감 자동 취소 · 기사 차량으로 배차).
 * 공용 DB 의 chk_vehicle_loan_cancellation 은 취소 상태에 취소한 사람(cancelled_by_user_id)을 요구함.
 * company-vehicle-loans.sql 로 만드는 테스트 DB 에는 그 규칙이 없어서, 같은 규칙을 이 트랜잭션 안에서만 더해 확인 (끝나면 되돌림).
 */
@Transactional
class VehicleLoanSystemCancelTest extends Ver18SpringTest {

	private static final LocalDateTime NOW = LocalDateTime.of(2099, 2, 1, 14, 45);

	@Autowired JdbcTemplate jdbc;
	@Autowired EntityManager em;
	@Autowired RequestDeadlineTransition transition;
	@Autowired CompanyVehicleLoanService loans;

	@BeforeEach
	void sameRuleAsSharedDatabase() {
		jdbc.execute("alter table company_vehicle_loans add constraint test_shared_loan_cancellation check ("
				+ "(status = 'CANCELLED' and cancelled_at is not null and cancelled_by_user_id is not null) or "
				+ "(status <> 'CANCELLED' and cancelled_at is null and cancelled_by_user_id is null)) not valid");
	}

	@Test
	void 모집_마감_자동_취소는_대여를_만든_사람을_취소자로_남기고_요청까지_취소한다() {
		long shipment = shipmentWithLoan(NOW);

		assertTrue(transition.cancelIfDue(shipment, NOW));
		em.flush();

		assertEquals("CANCELLED", value("select status from shipments where shipment_id = ?", shipment));
		assertEquals("CANCELLED", value("select status from company_vehicle_loans where shipment_id = ?", shipment));
		assertEquals(value("select created_by_user_id from company_vehicle_loans where shipment_id = ?", shipment),
				value("select cancelled_by_user_id from company_vehicle_loans where shipment_id = ?", shipment));
		assertEquals(RequestDeadlineTransition.REASON,
				value("select cancellation_reason from company_vehicle_loans where shipment_id = ?", shipment));
	}

	@Test
	void 취소한_사람이_있으면_그대로_남긴다() {
		long shipment = shipmentWithLoan(NOW.plusDays(1));
		long other = jdbc.queryForObject("select user_id from users where email = 'choi@test.com'", Long.class);

		loans.cancelUnstarted(shipment, other, "테스트 취소");

		assertEquals(String.valueOf(other), value("select cancelled_by_user_id from company_vehicle_loans where shipment_id = ?", shipment));
	}

	private String value(String sql, long id) {
		return jdbc.queryForObject(sql, String.class, id);
	}

	/** 시드① 행을 복사한 배차 대기 요청 + 예약 상태의 회사 차량 대여 1건 */
	private long shipmentWithLoan(LocalDateTime pickup) {
		String columns = String.join(",", jdbc.queryForList(
				"select column_name from information_schema.columns where table_name = 'shipments' and column_name <> 'shipment_id' order by ordinal_position",
				String.class));
		long id = jdbc.queryForObject("insert into shipments (" + columns + ") select " + columns
				+ " from shipments where title like '[시드①]%' returning shipment_id", Long.class);
		jdbc.update("update shipments set title = ?, status = 'REQUESTED', pickup_at = ?, requested_at = ?, delivery_at = null, "
				+ "delivery_due_at = null, group_id = null, is_urgent = false, vehicle_provision_type = null where shipment_id = ?",
				"loan cancel test " + id, pickup, pickup.minusDays(1), id);
		jdbc.update("insert into company_vehicle_loans (shipment_id, owner_company_id, created_by_user_id, handover_address, handover_lat, "
				+ "handover_lng, return_address, return_lat, return_lng, planned_handover_at) "
				+ "values (?, (select min(company_id) from companies), (select user_id from users where email = 'hwaju@test.com'), "
				+ "'인천 연수구 인수 주소', 37.4, 126.6, '인천 연수구 반납 주소', 37.4, 126.6, ?)", id, pickup);
		return id;
	}
}
