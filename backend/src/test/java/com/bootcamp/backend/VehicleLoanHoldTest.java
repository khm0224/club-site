package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.LocalDateTime;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.support.Ver18SpringTest;
import com.bootcamp.backend.vehicle.service.CompanyVehicleLoanService;

/**
 * 회사 차량 "반납 확인 보류": 공용 DB 의 chk_vehicle_loan_progress 는 복귀 중(RETURNING)에 반납 보고 시각이 비어 있기를 요구함.
 * company-vehicle-loans.sql 로 만드는 테스트 DB 에는 그 규칙이 없어서, 같은 규칙을 이 트랜잭션 안에서만 더해 확인 (끝나면 되돌림).
 */
@Transactional
class VehicleLoanHoldTest extends Ver18SpringTest {

	@Autowired
	JdbcTemplate jdbc;
	@Autowired
	CompanyVehicleLoanService loans;

	@Test
	void 보류하면_보고를_지우고_복귀_중으로_돌아가며_기사가_다시_보고할_수_있다() {
		// 시드: 이화주 회사가 보낸 요청의 배차 하나를 빌려 "반납 보고까지 한" 대여를 만듦
		Map<String, Object> a = jdbc.queryForMap("select a.shipment_assignment_id, a.shipment_id, a.vehicle_id, a.driver_id, d.user_id as driver_user, "
				+ "s.sender_company_id, u.user_id as manager from shipment_assignments a join shipments s on s.shipment_id = a.shipment_id "
				+ "join drivers d on d.driver_id = a.driver_id join users u on u.email = 'hwaju@test.com' "
				+ "join company_members m on m.user_id = u.user_id and m.company_id = s.sender_company_id and m.status = 'ACTIVE' "
				+ "order by a.shipment_assignment_id limit 1");
		long shipment = number(a, "shipment_id"), manager = number(a, "manager"), driverUser = number(a, "driver_user");
		jdbc.update("delete from company_vehicle_loans where shipment_id = ? or vehicle_id = ? or shipment_assignment_id = ?",
				shipment, number(a, "vehicle_id"), number(a, "shipment_assignment_id"));
		LocalDateTime planned = LocalDateTime.now().minusDays(1);
		jdbc.update("insert into company_vehicle_loans (shipment_id, shipment_assignment_id, vehicle_id, driver_id, owner_company_id, "
				+ "created_by_user_id, handover_address, handover_lat, handover_lng, return_address, return_lat, return_lng, planned_handover_at, "
				+ "handed_over_at, return_started_at, return_reported_at, return_reported_by_user_id, status) "
				+ "values (?,?,?,?,?,?,'인수 주소',37.4,126.6,'반납 주소',37.4,126.6,?,?,?,?,?,'RETURN_PENDING')",
				shipment, number(a, "shipment_assignment_id"), number(a, "vehicle_id"), number(a, "driver_id"), number(a, "sender_company_id"),
				manager, planned, planned, planned.plusHours(1), planned.plusHours(2), driverUser);
		sameRulesAsSharedDatabase();

		var held = loans.action(manager, shipment, "hold", "열쇠 확인 필요");

		assertEquals("RETURNING", held.status());
		assertEquals("열쇠 확인 필요", held.holdReason());
		assertNull(held.returnReportedAt(), "보류하면 보고는 없던 것으로");
		assertNull(jdbc.queryForObject("select return_reported_by_user_id from company_vehicle_loans where loan_id = ?", Long.class, held.loanId()));

		var again = loans.action(driverUser, shipment, "report", null);

		assertEquals("RETURN_PENDING", again.status());
		assertNotNull(again.returnReportedAt());
		assertNull(again.holdReason());
		assertEquals("RETURNED", loans.action(manager, shipment, "confirm", null).status());
	}

	private void sameRulesAsSharedDatabase() {
		jdbc.execute("alter table company_vehicle_loans add constraint test_shared_loan_progress check ("
				+ "(status <> 'IN_USE' or (return_started_at is null and return_reported_at is null)) and "
				+ "(status <> 'RETURNING' or (return_started_at is not null and return_reported_at is null)) and "
				+ "(status not in ('RETURN_PENDING', 'RETURNED') or return_reported_at is not null)) not valid");
		jdbc.execute("alter table company_vehicle_loans add constraint test_shared_loan_reporter check ("
				+ "(return_reported_at is null and return_reported_by_user_id is null) or "
				+ "(return_reported_at is not null and return_reported_by_user_id is not null)) not valid");
	}

	private static long number(Map<String, Object> row, String column) {
		return ((Number) row.get(column)).longValue();
	}
}
