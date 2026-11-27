package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.support.Ver18SpringTest;
import com.bootcamp.backend.user.dto.MyInfoUpdateRequest;
import com.bootcamp.backend.user.service.UserService;

import jakarta.persistence.EntityManager;
import tools.jackson.databind.ObjectMapper;

/**
 * 진행 중인 운송이 있는 기사의 연락처 잠금: 어느 배차 상태에서 막히고 언제 풀리는지.
 * 시드 기사(choi)의 배차 상태를 이 트랜잭션 안에서만 바꿔 확인 (끝나면 되돌림).
 */
@Transactional
class DriverContactLockTest extends Ver18SpringTest {

	private static final String NEW_PHONE = "010-7777-0004";

	@Autowired
	JdbcTemplate jdbc;
	@Autowired
	EntityManager em;
	@Autowired
	UserService users;

	@Test
	void 수락_대기부터_하차_완료까지는_막히고_끝난_배차만_있으면_바꿀_수_있다() throws Exception {
		long userId = jdbc.queryForObject("select user_id from users where email = 'choi@test.com'", Long.class);
		// 다른 테스트가 남긴 배차와 겹치지 않게, 다른 기사의 유효한 배차가 없는 요청의 것을 고름 (요청당 유효한 배차는 하나)
		long assignmentId = jdbc.queryForObject("select min(a.shipment_assignment_id) from shipment_assignments a "
				+ "join drivers d on d.driver_id = a.driver_id where d.user_id = ? and not exists (select 1 from shipment_assignments o "
				+ "where o.shipment_id = a.shipment_id and o.driver_id <> a.driver_id and o.status not in ('REJECTED', 'CANCELLED'))",
				Long.class, userId);
		String before = phone(userId);

		for (String status : new String[] { "PENDING", "ACCEPTED", "DEPARTED", "PICKED_UP", "DELIVERED" }) {
			onlyThisAssignmentIsOpen(userId, assignmentId, status);
			BusinessException error = assertThrows(BusinessException.class, () -> users.updateMe(userId, request(NEW_PHONE)), status);
			assertEquals(409, error.getStatus().value(), status);
			assertEquals(before, phone(userId), status);
		}

		for (String status : new String[] { "REJECTED", "CANCELLED", "COMPLETED" }) {
			onlyThisAssignmentIsOpen(userId, assignmentId, status);
			String next = "010-7777-" + (status.equals("REJECTED") ? "0005" : status.equals("CANCELLED") ? "0006" : "0007");
			users.updateMe(userId, request(next));
			em.flush();
			assertEquals(next, phone(userId), status);
		}
		assertEquals(Boolean.TRUE,
				jdbc.queryForObject("select phone_verified_at is null from users where user_id = ?", Boolean.class, userId),
				"바꾸면 지금처럼 본인인증이 풀림");
	}

	private void onlyThisAssignmentIsOpen(long userId, long assignmentId, String status) {
		jdbc.update("update shipment_assignments set status = 'CANCELLED' where driver_id = (select driver_id from drivers where user_id = ?)", userId);
		jdbc.update("update shipment_assignments set status = ? where shipment_assignment_id = ?", status, assignmentId);
		em.clear();
	}

	private String phone(long userId) {
		return jdbc.queryForObject("select phone from users where user_id = ?", String.class, userId);
	}

	private MyInfoUpdateRequest request(String phone) {
		String name = jdbc.queryForObject("select name from users where email = 'choi@test.com'", String.class);
		return new ObjectMapper().readValue("{\"name\":\"" + name + "\",\"email\":\"choi@test.com\",\"phone\":\"" + phone
				+ "\",\"currentPassword\":\"password123\"}", MyInfoUpdateRequest.class);
	}
}
