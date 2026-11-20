package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.support.Ver18Database;
import com.bootcamp.backend.support.Ver18SpringTest;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;

/**
 * P1 계정 · 보안 (2차_내용 3장).
 * P1-1 S5 로그아웃 · 토큰 무효화, 4-4 T2 (토큰 없음 · 만료 · 위조 → 401), P1-2 S1 로그인 실패 제한,
 * P1-3 S2 휴대폰 인증 재요청 제한.
 * 시드 계정을 건드리지 않도록 테스트마다 새로 가입한 계정을 씀.
 */
class P1AuthTests extends Ver18SpringTest {

	/** Ver18SpringTest 의 app.jwt.secret 과 같은 값 (만료 · ver 없는 토큰을 직접 만들 때) */
	private static final String TEST_SECRET = "test-only-jwt-secret-0123456789-abcdefghij";

	@Test
	void 로그아웃하면_같은_토큰과_다른_기기_토큰이_모두_401() throws Exception {
		String email = signup("p1-logout");
		String phone = login(email);
		String laptop = login(email);
		assertEquals(200, get("/api/users/me", phone).status());

		Res out = post("/api/users/me/logout", null, phone);
		assertEquals(200, out.status(), out.body());

		Res again = get("/api/users/me", phone);
		assertEquals(401, again.status(), again.body());
		// 로그아웃 · 계정 보안 변경으로 토큰 버전이 달라진 경우는 만료와 구분해서 알려 줌 (로그인 해제 진단, JwtAuthFilter)
		assertEquals("다른 곳에서 로그인했거나 로그아웃 · 계정 보안 변경으로 로그인이 해제되었습니다.", field(again.body(), "message"));
		assertEquals("TOKEN_VERSION_CHANGED", field(again.body(), "authReason"));
		assertEquals(401, get("/api/users/me", laptop).status(), "다른 기기 토큰도 무효");

		assertEquals(200, get("/api/users/me", login(email)).status(), "다시 로그인하면 새 토큰은 정상");
	}

	@Test
	void 정지된_계정의_토큰은_401() throws Exception {
		String email = signup("p1-suspended");
		String token = login(email);
		sql("update users set status = 'SUSPENDED' where lower(email) = lower('" + email + "')");

		Res r = get("/api/users/me", token);
		assertEquals(401, r.status(), r.body());
		assertEquals("이용할 수 없는 계정입니다.", field(r.body(), "message"));
	}

	@Test
	void T2_토큰_없음_만료_위조_버전없음은_401() throws Exception {
		assertEquals(401, get("/api/users/me", null).status(), "토큰 없음");

		String token = login(signup("p1-t2"));
		String userId = field(get("/api/users/me", token).body(), "userId");
		String forged = token.substring(0, token.length() - 4) + (token.endsWith("AAAA") ? "BBBB" : "AAAA");
		assertEquals(401, get("/api/users/me", forged).status(), "서명 위조");

		var key = Keys.hmacShaKeyFor(TEST_SECRET.getBytes(StandardCharsets.UTF_8));
		Instant past = Instant.now().minusSeconds(3600);
		String expired = Jwts.builder().subject(userId).claim("email", "x").claim("userType", "COMPANY")
				.claim("ver", 0).issuedAt(Date.from(past)).expiration(Date.from(past.plusSeconds(60)))
				.signWith(key).compact();
		Res e = get("/api/users/me", expired);
		assertEquals(401, e.status(), "만료");
		assertEquals("로그인이 만료되었습니다. 다시 로그인해 주세요.", field(e.body(), "message"));

		String noVer = Jwts.builder().subject(userId).claim("email", "x").claim("userType", "COMPANY")
				.expiration(Date.from(Instant.now().plusSeconds(600))).signWith(key).compact();
		assertEquals(401, get("/api/users/me", noVer).status(), "ver 없는 옛 토큰");
	}

	private static final String LOCKED = "로그인 시도가 너무 많습니다. 15분 후 다시 시도해 주세요.";

	@Test
	void S1_다섯번_틀리면_맞는_비밀번호도_429() throws Exception {
		String email = signup("p1-lock");
		for (int i = 1; i <= 4; i++) {
			Res r = loginWith(email, "wrong-password");
			assertEquals(401, r.status(), i + "번째: " + r.body());
		}
		Res fifth = loginWith(email, "wrong-password");
		assertEquals(429, fifth.status(), fifth.body());
		assertEquals(LOCKED, field(fifth.body(), "message"));

		Res right = loginWith(email.toUpperCase(), "password123");
		assertEquals(429, right.status(), "잠금 중에는 맞는 비밀번호도 거절 (대소문자 달라도 같은 이메일): " + right.body());
		assertEquals(LOCKED, field(right.body(), "message"));
	}

	@Test
	void S1_가입_안_된_이메일도_똑같이_잠긴다() throws Exception {
		String email = "p1-nobody-" + System.nanoTime() + "@test.com";
		for (int i = 1; i <= 4; i++) {
			assertEquals(401, loginWith(email, "password123").status());
		}
		Res fifth = loginWith(email, "password123");
		assertEquals(429, fifth.status(), fifth.body());
		assertEquals(LOCKED, field(fifth.body(), "message"));
	}

	@Test
	void S1_성공하면_실패_횟수가_초기화된다() throws Exception {
		String email = signup("p1-reset");
		for (int i = 0; i < 4; i++) {
			loginWith(email, "wrong-password");
		}
		assertEquals(200, loginWith(email, "password123").status());
		for (int i = 1; i <= 4; i++) {
			assertEquals(401, loginWith(email, "wrong-password").status(), "초기화됐으니 " + i + "번째 실패");
		}
	}

	/** 시연용 명의 조회에 등록된 번호 (최직영) */
	private static final String REGISTERED_PHONE = "010-1111-1111";

	@Test
	void S2_인증번호_바로_다시_요청하면_429() throws Exception {
		String token = login(signup("p1-resend"));
		Res first = requestPhoneCode(token);
		assertEquals(200, first.status(), first.body());
		assertEquals("60", field(first.body(), "resendAfterSeconds"));

		Res again = requestPhoneCode(token);
		assertEquals(429, again.status(), again.body());
		assertEquals("60초 후에 다시 요청할 수 있습니다.", field(again.body(), "message"));
	}

	@Test
	void S2_인증번호_다섯번_틀리면_요청도_확인도_429() throws Exception {
		String token = login(signup("p1-wrong"));
		String code = field(requestPhoneCode(token).body(), "demoCode");
		String wrong = code.equals("000000") ? "111111" : "000000";
		for (int i = 1; i <= 4; i++) {
			Res r = confirmPhone(token, wrong);
			assertEquals(400, r.status(), i + "번째: " + r.body());
		}
		String locked = "인증번호를 5번 틀렸습니다. 1시간 후 다시 시도해 주세요.";
		Res fifth = confirmPhone(token, wrong);
		assertEquals(429, fifth.status(), fifth.body());
		assertEquals(locked, field(fifth.body(), "message"));

		Res request = requestPhoneCode(token);
		assertEquals(429, request.status(), "잠금 중에는 다시 요청도 막힘: " + request.body());
		assertEquals(locked, field(request.body(), "message"));
		assertEquals(429, confirmPhone(token, code).status(), "잠금 중에는 맞는 번호도 거절");
	}

	private Res requestPhoneCode(String token) throws Exception {
		return post("/api/verifications/phone/request", "{\"phone\":\"" + REGISTERED_PHONE + "\"}", token);
	}

	private Res confirmPhone(String token, String code) throws Exception {
		return post("/api/verifications/phone/confirm",
				"{\"phone\":\"" + REGISTERED_PHONE + "\",\"code\":\"" + code + "\"}", token);
	}

	private Res loginWith(String email, String password) throws Exception {
		return post("/api/auth/login", "{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}", null);
	}

	/** 이름 = REGISTERED_PHONE 명의자 (최직영). 명의자가 다르면 인증번호 요청부터 막히므로 S2 테스트가 이 이름이어야 함 */
	private String signup(String prefix) throws Exception {
		String email = prefix + "-" + System.nanoTime() + "@test.com";
		Res r = post("/api/auth/signup/personal", "{\"email\":\"" + email + "\",\"password\":\"password123\","
				+ "\"name\":\"최직영\",\"agreeTerms\":true,\"agreePrivacy\":true}", null);
		assertEquals(201, r.status(), r.body());
		return email;
	}

	private static void sql(String update) throws Exception {
		try (var c = Ver18Database.get().getPostgresDatabase().getConnection(); var st = c.createStatement()) {
			st.executeUpdate(update);
		}
	}
}
