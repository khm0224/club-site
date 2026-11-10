package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.common.util.BusinessNumbers;
import com.bootcamp.backend.support.Ver18Database;
import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * P1-5 S6 회원 탈퇴 (2차_내용 3장). 결과 확인은 DB 를 직접 읽음 (탈퇴하면 API 로는 볼 수 없으므로).
 */
class P1WithdrawTests extends Ver18SpringTest {

	@Test
	void 회사_화주_탈퇴하면_익명화_소속종료_토큰무효_같은_이메일로_재가입() throws Exception {
		String email = "p1-wd-" + System.nanoTime() + "@test.com";
		Res signup = post("/api/auth/signup/company", "{\"email\":\"" + email + "\",\"password\":\"password123\","
				+ "\"name\":\"탈퇴화주\",\"phone\":\"010-1234-5678\",\"companyName\":\"탈퇴물산\",\"businessNumber\":\""
				+ randomBusinessNumber() + "\",\"agreeTerms\":true,\"agreePrivacy\":true}", null);
		assertEquals(201, signup.status(), signup.body());
		String token = login(email);
		String other = login(email);
		long userId = userId(email);

		Res wrong = withdraw(token, "wrong-password");
		assertEquals(400, wrong.status(), "비밀번호 틀림은 401 이 아니라 400: " + wrong.body());
		assertEquals("비밀번호가 올바르지 않습니다.", field(wrong.body(), "message"));
		assertEquals(200, get("/api/users/me", token).status(), "실패하면 그대로");

		Res ok = withdraw(token, "password123");
		assertEquals(200, ok.status(), ok.body());

		assertEquals(List.of("WITHDRAWN|withdrawn-" + userId + "@deleted.invalid|탈퇴한 회원|null|null|true|1"),
				rows("select status || '|' || email || '|' || name || '|' || coalesce(phone, 'null') || '|'"
						+ " || coalesce(phone_verified_at::text, 'null') || '|' || (withdrawn_at is not null)"
						+ " || '|' || token_version from users where user_id = " + userId));
		assertEquals(List.of("LEFT|true"), rows("select status || '|' || (left_at is not null)"
				+ " from company_members where user_id = " + userId));

		assertEquals(401, get("/api/users/me", token).status(), "탈퇴한 기기 토큰 무효");
		assertEquals(401, get("/api/users/me", other).status(), "다른 기기 토큰도 무효");
		assertEquals(401, post("/api/auth/login", "{\"email\":\"" + email + "\",\"password\":\"password123\"}", null)
				.status(), "옛 이메일 · 비밀번호로 로그인 불가");

		Res again = post("/api/auth/signup/personal", "{\"email\":\"" + email + "\",\"password\":\"password123\","
				+ "\"name\":\"다시가입\",\"agreeTerms\":true,\"agreePrivacy\":true}", null);
		assertEquals(201, again.status(), "같은 이메일로 다시 가입 가능: " + again.body());
		assertNotEquals(userId, userId(email), "새 계정");
	}

	@Test
	void 진행_중인_요청_화주와_진행_중인_배차_기사는_탈퇴_거절() throws Exception {
		// 시드: hwaju 는 REQUESTED 요청, choi 는 ACCEPTED 배차가 있음
		String requester = login("hwaju@test.com");
		Res r = withdraw(requester, "password123");
		assertEquals(400, r.status(), r.body());
		assertEquals("진행 중인 운송 요청을 먼저 취소하거나 완료해 주세요.", field(r.body(), "message"));
		assertEquals(200, get("/api/users/me", requester).status(), "거절되면 아무것도 안 바뀜");

		String driver = login("choi@test.com");
		Res d = withdraw(driver, "password123");
		assertEquals(400, d.status(), d.body());
		assertEquals("진행 중인 운송을 먼저 완료해 주세요.", field(d.body(), "message"));
		assertEquals(200, get("/api/users/me", driver).status());
	}

	@Test
	void 기사_탈퇴하면_운행_끄고_검토_중_지원서_철회() throws Exception {
		String email = "p1-wd-driver-" + System.nanoTime() + "@test.com";
		Res signup = post("/api/auth/signup/driver", "{\"email\":\"" + email + "\",\"password\":\"password123\","
				+ "\"name\":\"탈퇴기사\",\"licenseNumber\":\"11-" + System.nanoTime() % 1_000_000
				+ "\",\"agreeTerms\":true,\"agreePrivacy\":true}", null);
		assertEquals(201, signup.status(), signup.body());
		String token = login(email);
		long userId = userId(email);
		long driverId = Long.parseLong(rows("select driver_id from drivers where user_id = " + userId).get(0));
		long shipmentId = Long.parseLong(rows("select max(shipment_id) from shipments where status = 'REQUESTED'").get(0));
		execute("insert into shipment_applications (shipment_id, driver_id, status, applied_at)"
				+ " values (" + shipmentId + ", " + driverId + ", 'PENDING', now())");

		Res ok = withdraw(token, "password123");
		assertEquals(200, ok.status(), ok.body());

		assertEquals(List.of("false"), rows("select is_drivable::text from drivers where driver_id = " + driverId));
		assertEquals(List.of("WITHDRAWN|true"), rows("select status || '|' || (withdrawn_at is not null)"
				+ " from shipment_applications where driver_id = " + driverId));
		assertEquals(List.of("WITHDRAWN"), rows("select status from users where user_id = " + userId));
	}

	private Res withdraw(String token, String password) throws Exception {
		return post("/api/users/me/withdraw", "{\"password\":\"" + password + "\"}", token);
	}

	/** 앞 9자리는 매번 다르게, 마지막 자리는 검증번호가 맞는 값으로 (BusinessNumbers.isValid) */
	private static String randomBusinessNumber() {
		String head = String.format("%09d", Math.floorMod(System.nanoTime(), 1_000_000_000L));
		for (int last = 0; last <= 9; last++) {
			if (BusinessNumbers.isValid(head + last)) {
				return head + last;
			}
		}
		throw new AssertionError("검증번호를 못 찾음: " + head);
	}

	private static long userId(String email) throws SQLException {
		return Long.parseLong(rows("select user_id from users where lower(email) = lower('" + email + "')").get(0));
	}

	private static List<String> rows(String sql) throws SQLException {
		try (Connection c = Ver18Database.get().getPostgresDatabase().getConnection();
				var rs = c.createStatement().executeQuery(sql)) {
			List<String> out = new ArrayList<>();
			while (rs.next()) {
				out.add(rs.getString(1));
			}
			return out;
		}
	}

	private static void execute(String sql) throws SQLException {
		try (Connection c = Ver18Database.get().getPostgresDatabase().getConnection()) {
			c.createStatement().execute(sql);
		}
	}
}
