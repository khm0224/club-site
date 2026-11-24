package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * P1-4 S3 비밀번호 변경 · 재설정 (2차_내용 3장).
 * 재설정 인증번호는 응답에 없고 서버 로그에만 찍힘 → 테스트는 로그(CapturedOutput)에서 읽음.
 */
@ExtendWith(OutputCaptureExtension.class)
class P1PasswordTests extends Ver18SpringTest {

	/** 시연용 명의 조회에 박화주 이름으로 등록된 번호 */
	private static final String PHONE = "010-6666-6666";
	private static final String SENT = "입력한 정보가 일치하면 인증번호를 보냈습니다.";
	private static final Pattern LOGGED_CODE = Pattern.compile("비밀번호 재설정 인증번호 (\\d{6})");

	@Test
	void 비밀번호_변경하면_다른_기기는_401_지금_화면은_새_토큰으로_유지() throws Exception {
		String email = signup("p1-pw");
		String here = login(email);
		String other = login(email);

		Res wrong = changePassword(here, "wrong-password", "newpass456");
		assertEquals(400, wrong.status(), "현재 비밀번호 틀림은 401 이 아니라 400 (화면이 로그인으로 튕기지 않게): " + wrong.body());
		assertEquals("현재 비밀번호가 올바르지 않습니다.", field(wrong.body(), "message"));
		assertEquals(200, get("/api/users/me", here).status(), "실패하면 토큰은 그대로");

		Res same = changePassword(here, "password123", "password123");
		assertEquals(400, same.status(), same.body());

		Res ok = changePassword(here, "password123", "newpass456");
		assertEquals(200, ok.status(), ok.body());
		assertFalse(ok.body().contains("accessToken"), "새 토큰은 본문이 아니라 쿠키로 (C3): " + ok.body());
		String fresh = accessToken(ok);

		assertEquals(401, get("/api/users/me", here).status(), "바꾸기 전 토큰은 무효");
		assertEquals(401, get("/api/users/me", other).status(), "다른 기기 토큰도 무효");
		assertEquals(200, get("/api/users/me", fresh).status(), "새 토큰 쿠키로 로그인 유지");
		assertEquals(401, loginWith(email, "password123").status());
		assertEquals(200, loginWith(email, "newpass456").status());
	}

	@Test
	void 재설정_응답은_항상_같고_인증번호가_없다(CapturedOutput output) throws Exception {
		String email = phoneVerifiedUser("p1-reset");
		String before = login(email);

		Res unknown = resetRequest("p1-nobody-" + System.nanoTime() + "@test.com", PHONE);
		Res wrongPhone = resetRequest(email, "010-9999-9999");
		Res match = resetRequest(email, PHONE);
		for (Res r : new Res[] { unknown, wrongPhone, match }) {
			assertEquals(200, r.status(), r.body());
			assertEquals(SENT, field(r.body(), "message"));
			assertFalse(r.body().matches("(?s).*\\d{6}.*"), "응답에 인증번호 없음: " + r.body());
		}
		assertEquals(unknown.body(), match.body(), "일치 여부와 관계없이 응답이 똑같음");

		String code = lastLoggedCode(output);
		Res decoy = resetConfirm(email, "010-9999-9999", code, "newpass456");
		assertEquals(400, decoy.status(), "번호가 다르면 같은 인증번호여도 틀림: " + decoy.body());
		assertEquals("인증번호가 올바르지 않습니다.", field(decoy.body(), "message"));

		Res ok = resetConfirm(email, PHONE, code, "newpass456");
		assertEquals(200, ok.status(), ok.body());
		assertFalse(ok.body().contains("accessToken"), "재설정은 토큰을 주지 않음");
		assertEquals(401, get("/api/users/me", before).status(), "재설정 전 토큰은 무효");
		assertEquals(200, loginWith(email, "newpass456").status());
		assertEquals(400, resetConfirm(email, PHONE, code, "another789").status(), "쓴 인증번호는 다시 못 씀");
	}

	@Test
	void 재설정_인증번호_다섯번_틀리면_429() throws Exception {
		String email = phoneVerifiedUser("p1-reset-lock");
		assertEquals(200, resetRequest(email, PHONE).status());
		assertEquals(429, resetRequest(email, PHONE).status(), "재요청 60초 규칙도 같음");
		for (int i = 1; i <= 4; i++) {
			assertEquals(400, resetConfirm(email, PHONE, "000000", "newpass456").status(), i + "번째");
		}
		Res fifth = resetConfirm(email, PHONE, "000000", "newpass456");
		assertEquals(429, fifth.status(), fifth.body());
		assertEquals("인증번호를 5번 틀렸습니다. 1시간 후 다시 시도해 주세요.", field(fifth.body(), "message"));
		assertEquals(200, loginWith(email, "password123").status(), "비밀번호는 그대로");
	}

	@Test
	void 현재_비밀번호를_다섯번_틀리면_429_잠긴_동안은_맞아도_거절() throws Exception {
		String email = signup("p1-pw-lock");
		String token = login(email);
		for (int i = 1; i <= 4; i++) {
			assertEquals(400, changePassword(token, "wrong-password", "newpass456").status(), i + "번째");
		}
		Res fifth = changePassword(token, "wrong-password", "newpass456");
		assertEquals(429, fifth.status(), fifth.body());
		assertEquals("비밀번호를 여러 번 틀렸습니다. 15분 후 다시 시도해 주세요.", field(fifth.body(), "message"));
		assertEquals(429, changePassword(token, "password123", "newpass456").status(), "잠긴 동안은 맞는 비밀번호도 거절");
		assertEquals(429, post("/api/users/me/withdraw", "{\"password\":\"password123\"}", token).status(),
				"탈퇴의 비밀번호 확인도 같은 횟수로 셈");
		assertEquals(200, get("/api/users/me", token).status(), "로그인은 그대로");
		assertEquals(200, loginWith(email, "password123").status(), "로그인 실패 횟수와는 따로 셈");
	}

	private Res changePassword(String token, String current, String next) throws Exception {
		return patch("/api/users/me/password",
				"{\"currentPassword\":\"" + current + "\",\"newPassword\":\"" + next + "\"}", token);
	}

	private Res resetRequest(String email, String phone) throws Exception {
		return post("/api/auth/password-reset/request", "{\"email\":\"" + email + "\",\"phone\":\"" + phone + "\"}",
				null);
	}

	private Res resetConfirm(String email, String phone, String code, String newPassword) throws Exception {
		return post("/api/auth/password-reset/confirm", "{\"email\":\"" + email + "\",\"phone\":\"" + phone
				+ "\",\"code\":\"" + code + "\",\"newPassword\":\"" + newPassword + "\"}", null);
	}

	private static String lastLoggedCode(CapturedOutput output) {
		Matcher m = LOGGED_CODE.matcher(output.getAll());
		String code = null;
		while (m.find()) {
			code = m.group(1);
		}
		if (code == null) {
			throw new AssertionError("서버 로그에 재설정 인증번호 없음");
		}
		return code;
	}

	private Res loginWith(String email, String password) throws Exception {
		return post("/api/auth/login", "{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}", null);
	}

	private String signup(String prefix) throws Exception {
		return signup(prefix, "P1테스트");
	}

	private String signup(String prefix, String name) throws Exception {
		String email = prefix + "-" + System.nanoTime() + "@test.com";
		Res r = post("/api/auth/signup/personal", "{\"email\":\"" + email + "\",\"password\":\"password123\","
				+ "\"name\":\"" + name + "\",\"agreeTerms\":true,\"agreePrivacy\":true}", null);
		assertEquals(201, r.status(), r.body());
		return email;
	}

	/** 재설정은 본인인증 완료 회원만 → 명의자 이름(박화주)으로 가입하고 본인인증까지 */
	private String phoneVerifiedUser(String prefix) throws Exception {
		String email = signup(prefix, "박화주");
		String token = login(email);
		Res sent = post("/api/verifications/phone/request", "{\"phone\":\"" + PHONE + "\"}", token);
		assertEquals(200, sent.status(), sent.body());
		Res ok = post("/api/verifications/phone/confirm",
				"{\"phone\":\"" + PHONE + "\",\"code\":\"" + field(sent.body(), "demoCode") + "\"}", token);
		assertEquals(200, ok.status(), ok.body());
		return email;
	}
}
