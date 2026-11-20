package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.crypto.SecretKey;

import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;

import com.bootcamp.backend.common.security.TokenSessionLog;
import com.bootcamp.backend.support.Ver18SpringTest;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;

/**
 * 로그인 유지 규칙 두 가지:
 * 1) 한 곳에서만 로그인 (app.auth.single-session=true): 새로 로그인하면 같은 계정의 이전 로그인이 바로 풀림. 다른 계정은 영향 없음
 * 2) 로그인 시간 연장 (app.jwt.refresh-before-expiry-minutes=60): 쿠키로 쓰는 중에 남은 시간이 60분보다 적으면 새 토큰(다시 120분),
 *    넉넉하면 그대로, 헤더 토큰(Postman · 테스트)은 연장하지 않음. 연장돼도 토큰 버전은 그대로라 로그아웃 · 다른 곳 로그인으로 막힌 토큰은 계속 막힘
 */
@TestPropertySource(properties = { "app.auth.single-session=true", "app.jwt.refresh-before-expiry-minutes=60" })
class LoginSessionTest extends Ver18SpringTest {

	private static final String TEST_SECRET = "test-only-jwt-secret-0123456789-abcdefghij"; // Ver18SpringTest 의 app.jwt.secret

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	TokenSessionLog tokenSessionLog;

	// ===== 한 곳에서만 로그인 =====

	@Test
	void 새로_로그인하면_같은_계정의_이전_로그인이_바로_풀린다() throws Exception {
		String computerA = login("hwaju@test.com");
		assertEquals(200, get("/api/users/me", computerA).status());

		String computerB = login("hwaju@test.com"); // 다른 컴퓨터에서 같은 계정으로 로그인

		Res old = get("/api/users/me", computerA);
		assertEquals(401, old.status(), old.body());
		assertEquals("TOKEN_VERSION_CHANGED", field(old.body(), "authReason"));
		assertEquals(200, get("/api/users/me", computerB).status(), "새 로그인은 정상");
	}

	@Test
	void 동시에_두_곳에서_로그인해도_마지막_하나만_유효하다() throws Exception {
		// 토큰 버전을 엔티티에서 ++ 하면 동시에 로그인한 두 요청이 같은 값을 읽고 써서 두 토큰이 다 살아남음 → DB 한 번에 올리는지 확인
		ExecutorService pool = Executors.newFixedThreadPool(2);
		try {
			for (int round = 0; round < 5; round++) {
				CountDownLatch go = new CountDownLatch(1);
				Callable<String> task = () -> {
					go.await();
					return login("choi@test.com");
				};
				Future<String> a = pool.submit(task);
				Future<String> b = pool.submit(task);
				go.countDown(); // 둘을 거의 동시에 출발
				String tokenA = a.get(30, TimeUnit.SECONDS);
				String tokenB = b.get(30, TimeUnit.SECONDS);
				int valid = (get("/api/users/me", tokenA).status() == 200 ? 1 : 0) + (get("/api/users/me", tokenB).status() == 200 ? 1 : 0);
				assertEquals(1, valid, "동시 로그인 " + (round + 1) + "번째: 유효한 토큰은 정확히 하나");
			}
		} finally {
			pool.shutdownNow();
		}
	}

	@Test
	void 다른_계정의_로그인은_영향받지_않는다() throws Exception {
		String driver = login("choi@test.com");
		login("hwaju@test.com");
		login("hwaju@test.com");
		assertEquals(200, get("/api/users/me", driver).status());
	}

	@Test
	void 기사도_똑같이_한_곳에서만_로그인된다() throws Exception {
		String first = login("choi@test.com");
		String second = login("choi@test.com");
		assertEquals(401, get("/api/users/me", first).status());
		assertEquals(200, get("/api/users/me", second).status());
	}

	@Test
	void 로그인에_실패하면_다른_로그인이_풀리지_않는다() throws Exception {
		String logged = login("hwaju@test.com");
		Res wrong = post("/api/auth/login", "{\"email\":\"hwaju@test.com\",\"password\":\"wrong-password-1\"}", null);
		assertEquals(401, wrong.status());
		assertEquals(200, get("/api/users/me", logged).status(), "남이 비밀번호를 틀린 것만으로 내 로그인이 풀리면 안 됨");
	}

	// ===== 로그인 시간 연장 =====

	/** 만료까지 minutesLeft 분 남은 토큰을 DB 의 현재 토큰 버전으로 직접 만듦 (진짜 서명 키 사용) */
	private String tokenWithMinutesLeft(String email, String userType, long minutesLeft) {
		Map<String, Object> row = jdbc.queryForMap("select user_id, token_version from users where email = ?", email);
		SecretKey key = Keys.hmacShaKeyFor(TEST_SECRET.getBytes(StandardCharsets.UTF_8));
		Instant now = Instant.now();
		return Jwts.builder()
				.subject(String.valueOf(row.get("user_id")))
				.claim("email", email)
				.claim("userType", userType)
				.claim("ver", row.get("token_version"))
				.issuedAt(Date.from(now.minus(120 - minutesLeft, ChronoUnit.MINUTES)))
				.expiration(Date.from(now.plus(minutesLeft, ChronoUnit.MINUTES)))
				.signWith(key)
				.compact();
	}

	/** 토큰 payload 의 exp (초). 서명은 검사하지 않고 읽기만 */
	private static long expOf(String token) {
		String payload = new String(Base64.getUrlDecoder().decode(token.split("\\.")[1]), StandardCharsets.UTF_8);
		Matcher m = Pattern.compile("\"exp\"\\s*:\\s*(\\d+)").matcher(payload);
		assertTrue(m.find(), payload);
		return Long.parseLong(m.group(1));
	}

	@Test
	void 남은_시간이_적으면_쿠키를_새_토큰으로_갈아_끼워_다시_두_시간이_된다() throws Exception {
		String nearEnd = tokenWithMinutesLeft("hwaju@test.com", "COMPANY", 20);

		Res r = request("GET", "/api/users/me", null, "Cookie", "access_token=" + nearEnd);
		assertEquals(200, r.status(), r.body());
		String line = r.setCookie("access_token");
		assertNotNull(line, "연장된 쿠키가 내려와야 함");
		assertTrue(line.contains("Max-Age=7200"), line);
		assertTrue(line.contains("HttpOnly"), line);

		String renewed = r.cookieValue("access_token");
		long secondsLeft = expOf(renewed) - Instant.now().getEpochSecond();
		assertTrue(secondsLeft > 119 * 60 && secondsLeft <= 120 * 60, "새 토큰은 다시 약 2시간: " + secondsLeft + "초");
		assertEquals(200, get("/api/users/me", renewed).status(), "새 토큰으로 계속 쓸 수 있음");
	}

	@Test
	void 남은_시간이_넉넉하면_연장하지_않는다() throws Exception {
		String fresh = tokenWithMinutesLeft("hwaju@test.com", "COMPANY", 100);
		Res r = request("GET", "/api/users/me", null, "Cookie", "access_token=" + fresh);
		assertEquals(200, r.status(), r.body());
		assertNull(r.setCookie("access_token"), "남은 시간이 60분 이상이면 쿠키를 다시 내리지 않음");
	}

	@Test
	void 헤더_토큰은_연장하지_않는다() throws Exception {
		String nearEnd = tokenWithMinutesLeft("hwaju@test.com", "COMPANY", 20);
		Res r = request("GET", "/api/users/me", null, "Authorization", "Bearer " + nearEnd);
		assertEquals(200, r.status(), r.body());
		assertNull(r.setCookie("access_token"), "Postman · 테스트용 헤더 토큰은 그대로");
	}

	@Test
	void 이미_만료된_토큰은_연장되지_않고_401이다() throws Exception {
		String expired = tokenWithMinutesLeft("hwaju@test.com", "COMPANY", -5);
		Res r = request("GET", "/api/users/me", null, "Cookie", "access_token=" + expired);
		assertEquals(401, r.status(), r.body());
		assertEquals("TOKEN_EXPIRED", field(r.body(), "authReason"));
	}

	@Test
	void 연장되어도_다른_곳_로그인으로_막힌_토큰은_계속_막힌다() throws Exception {
		String nearEnd = tokenWithMinutesLeft("hwaju@test.com", "COMPANY", 20);
		Res r = request("GET", "/api/users/me", null, "Cookie", "access_token=" + nearEnd);
		String renewed = r.cookieValue("access_token");
		assertNotNull(renewed);

		login("hwaju@test.com"); // 다른 컴퓨터에서 로그인 → 버전이 올라감

		Res after = get("/api/users/me", renewed);
		assertEquals(401, after.status(), "연장된 토큰도 새 로그인 뒤에는 무효");
		assertEquals("TOKEN_VERSION_CHANGED", field(after.body(), "authReason"));
		assertFalse(after.body().isBlank());
	}

	// ===== 화면이 "한참 입력 없음"을 알린 경우 =====

	@Test
	void 화면이_입력_없음을_알리면_남은_시간이_적어도_연장하지_않는다() throws Exception {
		String nearEnd = tokenWithMinutesLeft("hwaju@test.com", "COMPANY", 20);

		Res idle = request("GET", "/api/users/me", null, "Cookie", "access_token=" + nearEnd, "X-Client-Idle", "1");
		assertEquals(200, idle.status(), idle.body());
		assertNull(idle.setCookie("access_token"), "1시간 동안 입력이 없던 화면의 요청으로는 연장하지 않음 (원래 만료 시각에 끝남)");

		// 표시가 없거나 "1" 이 아니면 사용 중인 화면 → 연장
		Res active = request("GET", "/api/users/me", null, "Cookie", "access_token=" + nearEnd, "X-Client-Idle", "0");
		assertNotNull(active.setCookie("access_token"));
	}

	@Test
	void 브라우저가_입력_없음_헤더를_보내도_CORS가_허용한다() throws Exception {
		// 화면(5173)이 서버(8080)로 커스텀 헤더를 보내려면 서버가 그 헤더를 허용해야 함 (사전 요청 OPTIONS)
		Res pre = request("OPTIONS", "/api/users/me", null, "Origin", "http://localhost:5173",
				"Access-Control-Request-Method", "GET", "Access-Control-Request-Headers", "x-client-idle");
		assertEquals(200, pre.status(), pre.body());
	}

	// ===== 토큰 남은 시간 로그 (30분마다 · 여기서는 직접 불러 확인) =====

	@Test
	void 토큰_남은_시간과_정리된_로그인을_서버_콘솔_로그로_남긴다() throws Exception {
		Logger logger = (Logger) LoggerFactory.getLogger(TokenSessionLog.class);
		ListAppender<ILoggingEvent> appender = new ListAppender<>();
		appender.start();
		logger.setLevel(Level.INFO);
		logger.addAppender(appender);
		try {
			String token = login("hwaju@test.com");
			assertEquals(200, get("/api/users/me", token).status());

			tokenSessionLog.logRemaining();
			List<String> lines = appender.list.stream().map(ILoggingEvent::getFormattedMessage).toList();
			assertTrue(lines.stream().anyMatch(l -> l.contains("기준 로그인 중인 계정")), lines.toString());
			assertTrue(lines.stream().anyMatch(l -> l.contains("hwaju@test.com (COMPANY) 남은 11") && l.contains("만료") && l.contains("마지막 요청 0분 전")), lines.toString());
			assertFalse(lines.toString().contains(token), "토큰 값은 로그에 남기지 않음");

			// 다른 컴퓨터에서 로그인하면 이전 기록은 거짓 정보가 되므로 정리됨
			appender.list.clear();
			login("hwaju@test.com");
			tokenSessionLog.logRemaining();
			List<String> after = appender.list.stream().map(ILoggingEvent::getFormattedMessage).toList();
			assertTrue(after.stream().anyMatch(l -> l.contains("정리") && l.contains("hwaju@test.com (로그아웃 · 다른 곳 로그인 · 비밀번호 변경)")), after.toString());
		} finally {
			logger.detachAppender(appender);
		}
	}
}
