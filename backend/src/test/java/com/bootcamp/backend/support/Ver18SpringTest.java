package com.bootcamp.backend.support;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * ver18 내장 DB 위에서 실제 서버(랜덤 포트)를 띄우는 테스트의 공통 부모.
 * ddl-auto=validate 그대로 → 엔티티와 ver18 이 다르면 컨텍스트가 안 떠서 테스트가 바로 실패 (P0 완료 기준 1번).
 */
// 기존 테스트는 같은 계정으로 여러 번 로그인해 옛 토큰을 계속 씀 → 기본은 동시 로그인 허용. 한 곳에서만 로그인은 LoginSessionTest 가 켜서 검사
@org.springframework.test.context.TestPropertySource(properties = "app.auth.single-session=false")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
public abstract class Ver18SpringTest {

	@LocalServerPort
	protected int port;

	private final HttpClient http = HttpClient.newHttpClient();

	@DynamicPropertySource
	static void ver18Database(DynamicPropertyRegistry registry) {
		registry.add("spring.datasource.url", Ver18Database::jdbcUrl);
		registry.add("spring.datasource.username", () -> "postgres");
		registry.add("spring.datasource.password", () -> "postgres");
		registry.add("spring.jpa.hibernate.ddl-auto", () -> "validate");
		registry.add("spring.jpa.show-sql", () -> "false");
		registry.add("app.jwt.secret", () -> "test-only-jwt-secret-0123456789-abcdefghij");
		registry.add("app.recurring.scheduler-enabled", () -> "false"); // 정기 배송 새벽 생성은 테스트가 직접 부름
		registry.add("app.recurring.generate-on-change", () -> "false"); // 규칙을 만든 직후 즉시 생성도 끔 (P5ImmediateTests 만 켬)
		registry.add("app.open-list.scheduler-enabled", () -> "false"); // 오래 기다리는 요청 알림은 테스트가 직접 부름
		registry.add("app.assignment.scheduler-enabled", () -> "false"); // 수락 대기 자동 만료(10번 #16)는 테스트가 직접 부름
	}

	/** setCookies = 응답의 Set-Cookie 줄들 (없으면 빈 목록) */
	protected record Res(int status, String body, List<String> setCookies) {

		/** 이름이 name 인 Set-Cookie 한 줄 전체 (속성 포함). 없으면 null */
		public String setCookie(String name) {
			return setCookies.stream().filter(c -> c.startsWith(name + "=")).findFirst().orElse(null);
		}

		/** 이름이 name 인 쿠키의 값만. 없으면 null */
		public String cookieValue(String name) {
			String line = setCookie(name);
			if (line == null) {
				return null;
			}
			String pair = line.split(";", 2)[0];
			return pair.substring(name.length() + 1);
		}
	}

	protected Res get(String path, String token) throws IOException, InterruptedException {
		return send(HttpRequest.newBuilder(uri(path)).GET(), token);
	}

	protected Res post(String path, String json, String token) throws IOException, InterruptedException {
		var b = HttpRequest.newBuilder(uri(path)).header("Content-Type", "application/json")
				.POST(json == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json));
		return send(b, token);
	}

	protected Res patch(String path, String json, String token) throws IOException, InterruptedException {
		var b = HttpRequest.newBuilder(uri(path)).header("Content-Type", "application/json")
				.method("PATCH", HttpRequest.BodyPublishers.ofString(json));
		return send(b, token);
	}

	protected String login(String email) throws IOException, InterruptedException {
		Res r = post("/api/auth/login", "{\"email\":\"" + email + "\",\"password\":\"password123\"}", null);
		if (r.status() != 200) {
			throw new AssertionError("로그인 실패 " + email + ": " + r);
		}
		return accessToken(r);
	}

	/** 로그인 · 비밀번호 변경 응답의 토큰 (C3: 본문이 아니라 httpOnly 쿠키 access_token) */
	protected static String accessToken(Res r) {
		String token = r.cookieValue("access_token");
		if (token == null || token.isEmpty()) {
			throw new AssertionError("Set-Cookie 에 access_token 없음: " + r);
		}
		return token;
	}

	/** 헤더를 직접 정해서 보냄 (쿠키 · CSRF 테스트용). headers = 이름, 값, 이름, 값 ... */
	protected Res request(String method, String path, String json, String... headers)
			throws IOException, InterruptedException {
		var b = HttpRequest.newBuilder(uri(path)).method(method,
				json == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json));
		if (json != null) {
			b.header("Content-Type", "application/json");
		}
		for (int i = 0; i < headers.length; i += 2) {
			b.header(headers[i], headers[i + 1]);
		}
		return send(b, null);
	}

	/** JSON 에서 첫 번째 "name":"값" 또는 "name":숫자 를 꺼냄 (테스트용 간단 파서) */
	protected static String field(String json, String name) {
		Matcher m = Pattern.compile("\"" + Pattern.quote(name) + "\"\\s*:\\s*(\"([^\"]*)\"|[-0-9.]+|true|false|null)")
				.matcher(json);
		if (!m.find()) {
			throw new AssertionError("JSON 에 " + name + " 없음: " + json);
		}
		return m.group(2) != null ? m.group(2) : m.group(1);
	}

	protected static int count(String json, String needle) {
		int n = 0;
		for (int i = json.indexOf(needle); i >= 0; i = json.indexOf(needle, i + needle.length())) {
			n++;
		}
		return n;
	}

	private Res send(HttpRequest.Builder b, String token) throws IOException, InterruptedException {
		if (token != null) {
			b.header("Authorization", "Bearer " + token);
		}
		HttpResponse<String> r = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
		return new Res(r.statusCode(), r.body(), r.headers().allValues("Set-Cookie"));
	}

	private URI uri(String path) {
		return URI.create("http://localhost:" + port + path);
	}
}
