package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * P1-8 쿠키 C3 · C4 (수정_단순 6번 Postman 표).
 * 토큰은 httpOnly 쿠키로만, 쿠키로 로그인한 요청은 CSRF 헤더 필수, 로그아웃 · 탈퇴는 Max-Age=0.
 */
class P1CookieTests extends Ver18SpringTest {

	private static final String CSRF_MESSAGE = "요청을 확인하지 못했습니다. 새로고침한 뒤 다시 시도해 주세요.";

	@Test
	void 로그인_응답_본문에_토큰이_없고_httpOnly_쿠키로_온다() throws Exception {
		String email = signup("p1-cookie-login");
		Res r = loginRes(email);
		assertEquals(200, r.status(), r.body());

		assertFalse(r.body().contains("accessToken"), "본문에 토큰 없음: " + r.body());
		assertFalse(r.body().contains(accessToken(r)), "본문 어디에도 토큰 값이 없음");
		assertEquals(email, field(r.body(), "email"));
		assertEquals("COMPANY", field(r.body(), "userType"), "화면 역할은 본문으로 (C4)");

		String cookie = r.setCookie("access_token");
		assertNotNull(cookie, "Set-Cookie: access_token");
		assertTrue(cookie.contains("HttpOnly"), cookie);
		assertTrue(cookie.contains("SameSite=Lax"), cookie);
		assertTrue(cookie.contains("Path=/api"), cookie);
		assertTrue(cookie.contains("Max-Age=7200"), cookie);
	}

	@Test
	void 쿠키만으로_조회되고_헤더가_있으면_헤더가_우선() throws Exception {
		String mine = accessToken(loginRes(signup("p1-cookie-me")));
		String otherEmail = signup("p1-cookie-other");
		String other = accessToken(loginRes(otherEmail));

		Res byCookie = request("GET", "/api/users/me", null, "Cookie", "access_token=" + mine);
		assertEquals(200, byCookie.status(), byCookie.body());
		assertEquals("COMPANY", field(byCookie.body(), "userType"), "앱이 뜰 때 이 값으로 화면 역할을 정함 (C4)");

		Res both = request("GET", "/api/users/me", null, "Cookie", "access_token=" + mine,
				"Authorization", "Bearer " + other);
		assertEquals(otherEmail, field(both.body(), "email"), "직접 적은 헤더가 저장된 쿠키보다 우선");
	}

	@Test
	void 쿠키로_로그인한_요청은_CSRF_헤더가_없으면_403() throws Exception {
		String email = signup("p1-cookie-csrf");
		String token = accessToken(loginRes(email));
		String body = "{\"email\":\"" + email + "\",\"phone\":\"010-1234-5678\",\"currentPassword\":\"password123\"}";

		// 처음 받는 응답에 XSRF-TOKEN 쿠키 (화면 스크립트가 읽어야 하므로 httpOnly 아님)
		Res first = request("GET", "/api/users/me", null, "Cookie", "access_token=" + token);
		String xsrfCookie = first.setCookie("XSRF-TOKEN");
		assertNotNull(xsrfCookie, "XSRF-TOKEN 쿠키를 내려 줌: " + first.setCookies());
		assertFalse(xsrfCookie.contains("HttpOnly"), xsrfCookie);
		String xsrf = first.cookieValue("XSRF-TOKEN");

		Res noHeader = request("PATCH", "/api/users/me", body, "Cookie", "access_token=" + token);
		assertEquals(403, noHeader.status(), noHeader.body());
		assertEquals(CSRF_MESSAGE, field(noHeader.body(), "message"));

		Res wrong = request("PATCH", "/api/users/me", body,
				"Cookie", "access_token=" + token + "; XSRF-TOKEN=" + xsrf, "X-XSRF-TOKEN", "not-the-token");
		assertEquals(403, wrong.status(), "쿠키 값과 다른 헤더: " + wrong.body());

		Res ok = request("PATCH", "/api/users/me", body,
				"Cookie", "access_token=" + token + "; XSRF-TOKEN=" + xsrf, "X-XSRF-TOKEN", xsrf);
		assertEquals(200, ok.status(), ok.body());
		assertEquals("010-1234-5678", field(ok.body(), "phone"));

		// Authorization 헤더로 온 요청은 다른 사이트가 만들 수 없음 → CSRF 검사 없음 (Postman · 테스트)
		assertEquals(200, patch("/api/users/me", body, token).status());
	}

	@Test
	void 쿠키가_있어도_로그인은_CSRF_헤더_없이_된다() throws Exception {
		String email = signup("p1-cookie-relogin");
		String token = accessToken(loginRes(email));

		Res again = request("POST", "/api/auth/login",
				"{\"email\":\"" + email + "\",\"password\":\"password123\"}", "Cookie", "access_token=" + token);
		assertEquals(200, again.status(), "/api/auth/** 는 토큰 쿠키를 안 봄: " + again.body());
	}

	@Test
	void 로그아웃하면_쿠키를_지우고_그_쿠키는_401() throws Exception {
		String token = accessToken(loginRes(signup("p1-cookie-logout")));

		Res out = post("/api/users/me/logout", null, token);
		assertEquals(200, out.status(), out.body());
		String cleared = out.setCookie("access_token");
		assertNotNull(cleared, "Set-Cookie 로 덮어써서 삭제: " + out.setCookies());
		assertEquals("", out.cookieValue("access_token"));
		assertTrue(cleared.contains("Max-Age=0"), cleared);
		assertTrue(cleared.contains("Path=/api"), "만들 때와 같은 경로여야 지워짐: " + cleared);

		// 브라우저가 쿠키를 안 지웠다고 해도 서버가 거절 (token_version) + 못 쓰는 쿠키는 다시 지우라고 응답
		Res stale = request("GET", "/api/users/me", null, "Cookie", "access_token=" + token);
		assertEquals(401, stale.status(), stale.body());
        assertTrue(stale.body().contains("\"authReason\":\"TOKEN_VERSION_CHANGED\""), stale.body());
		assertTrue(stale.setCookie("access_token").contains("Max-Age=0"), "못 쓰는 쿠키는 401 과 함께 삭제");

		Res byHeader = get("/api/users/me", token);
		assertEquals(401, byHeader.status());
		assertNull(byHeader.setCookie("access_token"), "헤더로 온 토큰이 틀렸을 때는 쿠키를 건드리지 않음");
	}

	@Test
	void 탈퇴하면_쿠키를_지운다() throws Exception {
		String token = accessToken(loginRes(signup("p1-cookie-withdraw")));

		Res r = post("/api/users/me/withdraw", "{\"password\":\"password123\"}", token);
		assertEquals(200, r.status(), r.body());
		assertTrue(r.setCookie("access_token").contains("Max-Age=0"), r.setCookies().toString());
	}

	private Res loginRes(String email) throws Exception {
		return post("/api/auth/login", "{\"email\":\"" + email + "\",\"password\":\"password123\"}", null);
	}

	private String signup(String prefix) throws Exception {
		String email = prefix + "-" + System.nanoTime() + "@test.com";
		Res r = post("/api/auth/signup/personal", "{\"email\":\"" + email + "\",\"password\":\"password123\","
				+ "\"name\":\"P1테스트\",\"agreeTerms\":true,\"agreePrivacy\":true}", null);
		assertEquals(201, r.status(), r.body());
		return email;
	}
}
