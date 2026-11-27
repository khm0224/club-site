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

		Res changed = updatePw(token, "박화주", email, "010-7777-0001");
		assertEquals(200, changed.status(), changed.body());
		assertEquals("010-7777-0001", field(changed.body(), "phone"));
		assertEquals("false", field(changed.body(), "phoneVerified"), "번호가 바뀌면 다시 본인인증");
	}

	@Test
	void 연락처가_저장된_계정은_다른_번호로_인증해도_연락처가_바뀌지_않는다() throws Exception {
		String email = phoneVerifiedUser("p1-me-ownphone");
		String token = login(email);

		// 연락처를 바꾸면 인증이 풀림 (명의 번호 6666 → 6665)
		Res changed = updatePw(token, "박화주", email, "010-6666-6665");
		assertEquals(200, changed.status(), changed.body());
		assertEquals("false", field(changed.body(), "phoneVerified"));

		// 인증 화면에서 명의 번호(6666)를 넣어도 다른 번호라서 막힘 — 인증도 안 되고 연락처도 안 바뀜
		Res other = post("/api/verifications/phone/request", "{\"phone\":\"" + PHONE + "\"}", token);
		assertEquals(400, other.status(), other.body());
		assertEquals("내 정보에 등록된 연락처(010-6666-6665)와 다른 번호입니다. 번호를 바꾸려면 내 정보에서 연락처를 먼저 수정해 주세요.",
				field(other.body(), "message"));
		String me = get("/api/users/me", token).body();
		assertEquals("010-6666-6665", field(me, "phone"), "연락처 그대로");
		assertEquals("false", field(me, "phoneVerified"), "인증도 안 됨");

		// 저장된 번호(6665)는 기관에 없는 번호라 인증할 수 없음
		Res unknown = post("/api/verifications/phone/request", "{\"phone\":\"010-6666-6665\"}", token);
		assertEquals(404, unknown.status(), unknown.body());

		// 연락처를 명의 번호로 되돌리면 그 번호는 "내 번호"라서 더 이상 번호 불일치로 막히지 않음.
		// (방금 인증번호를 받았으므로 재요청 60초 대기 429 가 나오지만, 그건 번호 확인을 통과한 뒤의 규칙)
		assertEquals(200, updatePw(token, "박화주", email, PHONE).status());
		Res back = post("/api/verifications/phone/request", "{\"phone\":\"" + PHONE + "\"}", token);
		assertEquals(429, back.status(), back.body());
		assertEquals("60초 후에 다시 요청할 수 있습니다.", field(back.body(), "message"));
	}

	@Test
	void 이름을_바꾸면_본인인증_초기화() throws Exception {
		String email = phoneVerifiedUser("p1-me-name");
		String token = login(email);

		Res blank = update(token, "   ", email, PHONE);
		assertEquals(400, blank.status(), blank.body());
		assertEquals("이름을 입력해 주세요.", field(blank.body(), "message"));

		Res renamed = updatePw(token, "김개명", email, PHONE);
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
	void 진행_중인_운송이_있는_기사는_연락처를_못_바꾼다() throws Exception {
		// 시드: choi 는 ACCEPTED 배차가 있는 기사. 거절되므로 시드 값은 그대로
		String token = login("choi@test.com");
		String me = get("/api/users/me", token).body();

		Res r = updatePw(token, field(me, "name"), "choi@test.com", "010-7777-0003");
		assertEquals(409, r.status(), r.body());
		assertEquals("진행 중인 운송이 있어 연락처를 바꿀 수 없습니다. 운송이 끝나고 화주가 완료를 확인한 뒤 바꿔 주세요.", field(r.body(), "message"));
		String after = get("/api/users/me", token).body();
		assertEquals(field(me, "phone"), field(after, "phone"), "연락처 그대로");
		assertEquals(field(me, "phoneVerified"), field(after, "phoneVerified"), "본인인증도 그대로");

		// 연락처를 안 바꾸는 저장은 그대로 됨
		assertEquals(200, update(token, field(me, "name"), "choi@test.com", field(me, "phone")).status());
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

	@Test
	void 명의자가_다른_번호는_인증번호를_보내지_않고_횟수에도_안_넣는다() throws Exception {
		// 연락처가 비어 있는 계정 (가입 때 안 넣음) → "등록된 번호만" 검사에 안 걸리는 경우
		String email = "p1-me-otherphone-" + System.nanoTime() + "@test.com";
		assertEquals(201, post("/api/auth/signup/personal", "{\"email\":\"" + email + "\",\"password\":\"password123\","
				+ "\"name\":\"박화주\",\"agreeTerms\":true,\"agreePrivacy\":true}", null).status());
		String token = login(email);

		// 노개인 명의 번호: 문자(인증번호)를 보내기 전에 막힘
		Res other = post("/api/verifications/phone/request", "{\"phone\":\"010-4101-0004\"}", token);
		assertEquals(400, other.status(), other.body());
		assertEquals("가입한 이름과 휴대폰 명의자가 다릅니다.", field(other.body(), "message"));
		assertEquals("null", field(other.body(), "data"), "인증번호가 나가지 않음");

		// 문자가 안 나갔으니 60초 대기 · 횟수에 안 들어감 → 바로 내 명의 번호로 받을 수 있음
		Res mine = post("/api/verifications/phone/request", "{\"phone\":\"" + PHONE + "\"}", token);
		assertEquals(200, mine.status(), mine.body());
		Res ok = post("/api/verifications/phone/confirm",
				"{\"phone\":\"" + PHONE + "\",\"code\":\"" + field(mine.body(), "demoCode") + "\"}", token);
		assertEquals(200, ok.status(), ok.body());
	}

	@Test
	void 이메일을_바꾸려면_현재_비밀번호가_필요하다() throws Exception {
		String email = phoneVerifiedUser("p1-me-email");
		String token = login(email);
		String next = "p1-me-email-new-" + System.nanoTime() + "@test.com";

		Res none = update(token, "박화주", next, PHONE);
		assertEquals(400, none.status(), none.body());
		assertEquals("이메일을 바꾸려면 현재 비밀번호를 입력해 주세요.", field(none.body(), "message"));

		Res wrong = updateWithPassword(token, next, "wrong-password");
		assertEquals(400, wrong.status(), "틀리면 401 이 아니라 400 (화면이 로그인으로 튕기지 않게): " + wrong.body());
		assertEquals("현재 비밀번호가 올바르지 않습니다.", field(wrong.body(), "message"));

		Res ok = updateWithPassword(token, next, "password123");
		assertEquals(200, ok.status(), ok.body());
		assertEquals(next, field(ok.body(), "email"));
		assertEquals(200, update(token, "박화주", next, PHONE).status(), "이메일이 그대로면 비밀번호 없이 저장");
	}

	@Test
	void 이름이나_연락처를_바꾸려면_현재_비밀번호가_필요하다() throws Exception {
		String email = phoneVerifiedUser("p1-me-pw");
		String token = login(email);
		String noPw = "이름이나 연락처를 바꾸려면 현재 비밀번호를 입력해 주세요.";

		Res phone = update(token, "박화주", email, "010-7777-0002");
		assertEquals(400, phone.status(), phone.body());
		assertEquals(noPw, field(phone.body(), "message"));
		Res name = update(token, "김개명", email, PHONE);
		assertEquals(400, name.status(), name.body());
		assertEquals(noPw, field(name.body(), "message"));

		Res wrong = patch("/api/users/me", "{\"name\":\"박화주\",\"email\":\"" + email
				+ "\",\"phone\":\"010-7777-0002\",\"currentPassword\":\"wrong-password\"}", token);
		assertEquals(400, wrong.status(), wrong.body());
		assertEquals("현재 비밀번호가 올바르지 않습니다.", field(wrong.body(), "message"));

		String me = get("/api/users/me", token).body();
		assertEquals(PHONE, field(me, "phone"), "거절되면 연락처 그대로");
		assertEquals("박화주", field(me, "name"));
		assertEquals("true", field(me, "phoneVerified"));

		Res ok = updatePw(token, "박화주", email, "010-7777-0002");
		assertEquals(200, ok.status(), ok.body());
		assertEquals("010-7777-0002", field(ok.body(), "phone"));
	}

	private Res updatePw(String token, String name, String email, String phone) throws Exception {
		return patch("/api/users/me", "{\"name\":\"" + name + "\",\"email\":\"" + email + "\",\"phone\":\"" + phone
				+ "\",\"currentPassword\":\"password123\"}", token);
	}

	private Res updateWithPassword(String token, String email, String currentPassword) throws Exception {
		return patch("/api/users/me", "{\"name\":\"박화주\",\"email\":\"" + email + "\",\"phone\":\"" + PHONE
				+ "\",\"currentPassword\":\"" + currentPassword + "\"}", token);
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
