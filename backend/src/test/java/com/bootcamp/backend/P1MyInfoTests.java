package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.support.Ver18SpringTest;

/** P1-7 내 정보 수정 (수정_단순 4-3): 이름 · 이메일 · 연락처, 번호 · 이름이 바뀌면 본인인증 초기화 */
class P1MyInfoTests extends Ver18SpringTest {

	/** 시연용 명의 조회에 박화주 이름으로 등록된 번호 */
	private static final String PHONE = "010-6666-6666";

	@Test
	void 번호를_바꾸면_본인인증_초기화_그대로면_유지() throws Exception {
		String email = phoneVerifiedUser("p1-me-phone");
		String token = login(email);

		Res same = update(token, "박화주", email, PHONE);
		assertEquals(200, same.status(), same.body());
		assertEquals("true", field(same.body(), "phoneVerified"), "바뀐 게 없으면 인증 유지");

		Res noName = patch("/api/users/me", "{\"email\":\"" + email + "\",\"phone\":\"" + PHONE + "\"}", token);
		assertEquals(200, noName.status(), "이름을 빼고 보내도 됨 (그대로 둠): " + noName.body());
		assertEquals("박화주", field(noName.body(), "name"));
		assertEquals("true", field(noName.body(), "phoneVerified"));

		Res changed = update(token, "박화주", email, "010-7777-0001");
		assertEquals(200, changed.status(), changed.body());
		assertEquals("010-7777-0001", field(changed.body(), "phone"));
		assertEquals("false", field(changed.body(), "phoneVerified"), "번호가 바뀌면 다시 본인인증");
	}

	@Test
	void 이름을_바꾸면_본인인증_초기화() throws Exception {
		String email = phoneVerifiedUser("p1-me-name");
		String token = login(email);

		Res blank = update(token, "   ", email, PHONE);
		assertEquals(400, blank.status(), blank.body());
		assertEquals("이름을 입력해 주세요.", field(blank.body(), "message"));

		Res renamed = update(token, "김개명", email, PHONE);
		assertEquals(200, renamed.status(), renamed.body());
		assertEquals("김개명", field(renamed.body(), "name"));
		assertEquals("false", field(renamed.body(), "phoneVerified"), "인증한 이름과 달라지면 다시 본인인증");
	}

	@Test
	void 인증이_끝난_기사는_이름을_못_바꾼다() throws Exception {
		// 시드: choi 는 승인된 기사. 거절되므로 시드 값은 그대로
		String token = login("choi@test.com");
		String me = get("/api/users/me", token).body();

		Res r = update(token, "최개명", "choi@test.com", field(me, "phone"));
		assertEquals(400, r.status(), r.body());
		assertEquals("기사 인증이 끝난 뒤에는 이름을 바꿀 수 없습니다. 고객센터로 문의해 주세요.", field(r.body(), "message"));
		assertEquals(field(me, "name"), field(get("/api/users/me", token).body(), "name"));
	}

	@Test
	void 탈퇴_계정용_이메일은_가입_수정에_못_쓴다() throws Exception {
		Res signup = post("/api/auth/signup/personal", "{\"email\":\"withdrawn-1@deleted.invalid\","
				+ "\"password\":\"password123\",\"name\":\"예약주소\",\"agreeTerms\":true,\"agreePrivacy\":true}", null);
		assertEquals(400, signup.status(), signup.body());
		assertEquals("사용할 수 없는 이메일입니다.", field(signup.body(), "message"));

		String email = phoneVerifiedUser("p1-me-reserved");
		Res r = update(login(email), "박화주", "Withdrawn-1@Deleted.Invalid", PHONE);
		assertEquals(400, r.status(), r.body());
		assertEquals("사용할 수 없는 이메일입니다.", field(r.body(), "message"));
	}

	private Res update(String token, String name, String email, String phone) throws Exception {
		return patch("/api/users/me", "{\"name\":\"" + name + "\",\"email\":\"" + email + "\",\"phone\":\"" + phone
				+ "\"}", token);
	}

	/** 명의자 이름(박화주)으로 가입하고 본인인증까지 */
	private String phoneVerifiedUser(String prefix) throws Exception {
		String email = prefix + "-" + System.nanoTime() + "@test.com";
		Res signup = post("/api/auth/signup/personal", "{\"email\":\"" + email + "\",\"password\":\"password123\","
				+ "\"name\":\"박화주\",\"agreeTerms\":true,\"agreePrivacy\":true}", null);
		assertEquals(201, signup.status(), signup.body());
		String token = login(email);
		Res sent = post("/api/verifications/phone/request", "{\"phone\":\"" + PHONE + "\"}", token);
		assertEquals(200, sent.status(), sent.body());
		Res ok = post("/api/verifications/phone/confirm",
				"{\"phone\":\"" + PHONE + "\",\"code\":\"" + field(sent.body(), "demoCode") + "\"}", token);
		assertEquals(200, ok.status(), ok.body());
		return email;
	}
}
