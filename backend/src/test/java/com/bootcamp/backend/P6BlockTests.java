package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.support.Ver18Database;
import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * P6-4 차단 (수정_단순 4-2 B5): 차단 · 해제 · 목록 API + P3 화면에서 서로 안 보이게.
 * 차단은 운송으로 엮인 적 있는 상대만 (REPORT 14) → API 테스트는 시드(화주 이화주 ↔ 기사 최직영, [시드②] 배차),
 * 화면 필터 테스트는 시드(화주 이화주 ↔ 기사 김지입, [시드③] 배차 · [시드⑤] 공개 요청)를 쓰고 끝나면 차단을 원래대로 풂
 */
class P6BlockTests extends Ver18SpringTest {

	/** 냉장탑차가 필요해서 시드 기사는 아무도 수락 못 하는 공개 요청 → 다른 테스트가 상태를 바꿀 일이 없음 */
	private static final String OPEN_SEED_TITLE = "[시드⑤] 성수 → 인천 냉장 식품";

	@Test
	void 차단_목록_해제() throws Exception {
		releaseAll("hwaju@test.com", "choi@test.com");
		String me = login("hwaju@test.com");
		Long otherId = userId(login("choi@test.com"));
		try {
			Res r = post("/api/blocks", "{\"userId\":" + otherId + ",\"reason\":\"  연락이 안 됨  \"}", me);
			assertEquals(201, r.status(), r.body());
			assertEquals("연락이 안 됨", field(r.body(), "reason"), "사유는 앞뒤 공백 제거");

			Res list = get("/api/blocks", me);
			assertEquals(200, list.status(), list.body());
			assertEquals(otherId.toString(), field(list.body(), "userId"));
			assertEquals("최직영", field(list.body(), "name"));

			Res release = delete("/api/blocks/" + otherId, me);
			assertEquals(200, release.status(), release.body());
			assertEquals(0, count(get("/api/blocks", me).body(), "\"blockId\""), "풀면 목록에서 빠짐");

			Res again = delete("/api/blocks/" + otherId, me);
			assertEquals(404, again.status(), "이미 풀었으면 404");
			assertEquals("차단한 회원이 아닙니다.", field(again.body(), "message"));

			Res reblock = post("/api/blocks", "{\"userId\":" + otherId + "}", me);
			assertEquals(201, reblock.status(), "푼 뒤 다시 차단 가능 (새 행): " + reblock.body());
		} finally {
			releaseAll("hwaju@test.com", "choi@test.com");
		}
	}

	@Test
	void 운송으로_엮인_적_없는_회원은_차단할_수_없고_이름도_안_나온다() throws Exception {
		User stranger = newUser("p6-block-stranger");
		Long choiId = userId(login("choi@test.com"));

		Res r = post("/api/blocks", "{\"userId\":" + choiId + "}", stranger.token());
		assertEquals(404, r.status(), r.body());
		assertEquals("회원을 찾을 수 없습니다.", field(r.body(), "message"), "없는 회원과 같은 답");
		assertFalse(r.body().contains("최직영"), r.body());
		assertEquals(0, count(get("/api/blocks", stranger.token()).body(), "\"blockId\""));
	}

	@Test
	void 잘못된_차단은_거절() throws Exception {
		User me = newUser("p6-block-bad");

		Res self = post("/api/blocks", "{\"userId\":" + me.userId() + "}", me.token());
		assertEquals(400, self.status(), self.body());
		assertEquals("자기 자신은 차단할 수 없습니다.", field(self.body(), "message"));

		Res missing = post("/api/blocks", "{\"userId\":999999999}", me.token());
		assertEquals(404, missing.status(), missing.body());

		Res noTarget = post("/api/blocks", "{}", me.token());
		assertEquals(400, noTarget.status(), noTarget.body());
		assertEquals("차단할 회원을 선택해 주세요.", field(noTarget.body(), "message"));

		releaseAll("hwaju@test.com", "choi@test.com");
		String shipper = login("hwaju@test.com");
		String other = login("choi@test.com");
		Long otherId = userId(other);
		try {
			assertEquals(201, post("/api/blocks", "{\"userId\":" + otherId + "}", shipper).status());
			Res dup = post("/api/blocks", "{\"userId\":" + otherId + "}", shipper);
			assertEquals(409, dup.status(), dup.body());
			assertEquals("이미 차단한 회원입니다.", field(dup.body(), "message"));

			assertEquals(0, count(get("/api/blocks", other).body(), "\"blockId\""), "남의 차단 목록은 안 보임");
		} finally {
			releaseAll("hwaju@test.com", "choi@test.com");
		}
	}

	@Test
	void 로그인_안하면_401() throws Exception {
		assertEquals(401, get("/api/blocks", null).status());
		assertEquals(401, post("/api/blocks", "{\"userId\":1}", null).status());
	}

	@Test
	void 화주가_기사를_차단하면_서로_목록_상세_지원에서_안_보인다() throws Exception {
		String driver = login("kim@test.com");
		String shipper = login("hwaju@test.com");
		Long driverId = userId(driver);
		long shipmentId = seedShipmentId();
		try {
			assertTrue(inOpenList(driver, shipmentId), "차단 전에는 목록에 보임");
			assertEquals(200, get("/api/requests/open/" + shipmentId, driver).status());

			assertEquals(201, post("/api/blocks", "{\"userId\":" + driverId + "}", shipper).status());

			assertFalse(inOpenList(driver, shipmentId), "차단 후 기사 목록에서 빠짐");
			assertEquals(404, get("/api/requests/open/" + shipmentId, driver).status(), "상세는 없는 요청과 같은 404");
			Res apply = post("/api/requests/" + shipmentId + "/applications", "{}", driver);
			assertEquals(404, apply.status(), "지원도 404: " + apply.body());

			assertEquals(200, delete("/api/blocks/" + driverId, shipper).status());
			assertTrue(inOpenList(driver, shipmentId), "풀면 다시 보임");
			assertEquals(200, get("/api/requests/open/" + shipmentId, driver).status());
		} finally {
			releaseAll("hwaju@test.com", "kim@test.com");
		}
	}

	@Test
	void 기사가_화주를_차단해도_서로_안_보인다() throws Exception {
		String driver = login("kim@test.com");
		Long shipperId = userId(login("hwaju@test.com"));
		long shipmentId = seedShipmentId();
		try {
			assertEquals(201, post("/api/blocks", "{\"userId\":" + shipperId + "}", driver).status());
			assertFalse(inOpenList(driver, shipmentId), "내가 차단한 화주의 요청도 빠짐");
			assertEquals(404, get("/api/requests/open/" + shipmentId, driver).status());
		} finally {
			releaseAll("hwaju@test.com", "kim@test.com");
		}
	}

	// ===== 도우미 =====

	private record User(Long userId, String token) {
	}

	private User newUser(String prefix) throws Exception {
		String email = prefix + "-" + System.nanoTime() + "@test.com";
		Res r = post("/api/auth/signup/personal", "{\"email\":\"" + email + "\",\"password\":\"password123\","
				+ "\"name\":\"P6테스트\",\"agreeTerms\":true,\"agreePrivacy\":true}", null);
		assertEquals(201, r.status(), r.body());
		String token = login(email);
		return new User(userId(token), token);
	}

	private Long userId(String token) throws Exception {
		return Long.valueOf(field(get("/api/users/me", token).body(), "userId"));
	}

	private Res delete(String path, String token) throws Exception {
		return request("DELETE", path, null, "Authorization", "Bearer " + token);
	}

	/** 공개 목록 전체(한 쪽 50개)에 이 요청 번호가 있는지 */
	private boolean inOpenList(String token, long shipmentId) throws Exception {
		Res r = get("/api/requests/open?size=50", token);
		assertEquals(200, r.status(), r.body());
		return Pattern.compile("\"shipmentId\"\\s*:\\s*" + shipmentId + "\\b").matcher(r.body()).find();
	}

	private static long seedShipmentId() throws Exception {
		try (var c = Ver18Database.get().getPostgresDatabase().getConnection();
				var st = c.prepareStatement("select shipment_id from shipments where title = ?")) {
			st.setString(1, OPEN_SEED_TITLE);
			try (var rs = st.executeQuery()) {
				assertTrue(rs.next(), "시드에 " + OPEN_SEED_TITLE + " 가 없음");
				long id = rs.getLong(1);
				assertNotEquals(0, id);
				return id;
			}
		}
	}

	/** 실패해도 다른 테스트에 차단이 남지 않게 두 사람 사이 진행 중 차단을 모두 풂 */
	private static void releaseAll(String emailA, String emailB) throws Exception {
		try (var c = Ver18Database.get().getPostgresDatabase().getConnection();
				var st = c.prepareStatement("""
						update user_blocks set released_at = greatest(created_at, localtimestamp)
						where released_at is null
						  and blocker_user_id in (select user_id from users where email in (?, ?))
						  and blocked_user_id in (select user_id from users where email in (?, ?))
						""")) {
			st.setString(1, emailA);
			st.setString(2, emailB);
			st.setString(3, emailA);
			st.setString(4, emailB);
			st.executeUpdate();
		}
	}
}
