package com.bootcamp.backend.support;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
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
	}

	protected record Res(int status, String body) {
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
		return field(r.body(), "accessToken");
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
		return new Res(r.statusCode(), r.body());
	}

	private URI uri(String path) {
		return URI.create("http://localhost:" + port + path);
	}
}
