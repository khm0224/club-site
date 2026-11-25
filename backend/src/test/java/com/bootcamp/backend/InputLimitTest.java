package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.*;

import java.io.ByteArrayInputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.StringJoiner;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * REPORT 19 · 22 · 25 입력 크기 제한:
 * 짐 목록 최대 50개, 로그인 이메일 형식 · 255자, 메모 · 화물 설명 500자, 요청 본문 1MB (회사 차량 사진 등록 · 수정만 8MB).
 * 모두 검사 단계(컨트롤러 @Valid · 필터)에서 막혀 카카오 · DB 까지 가지 않음.
 */
class InputLimitTest extends Ver18SpringTest {

	@Test
	void 로그인_이메일은_형식과_255자를_검사한다() throws Exception {
		String longEmail = "a".repeat(250) + "@test.com";
		Res tooLong = post("/api/auth/login", "{\"email\":\"" + longEmail + "\",\"password\":\"password123\"}", null);
		assertEquals(400, tooLong.status(), tooLong.body());
		// 너무 긴 값은 길이 · 형식 검사 둘 다 걸림 (어느 문구가 먼저 나올지는 정해져 있지 않음)
		assertTrue(java.util.Set.of("이메일은 255자 이하로 입력해 주세요.", "이메일 형식이 올바르지 않습니다.")
				.contains(field(tooLong.body(), "message")), tooLong.body());

		Res notEmail = post("/api/auth/login", "{\"email\":\"not-an-email\",\"password\":\"password123\"}", null);
		assertEquals(400, notEmail.status(), notEmail.body());
		assertEquals("이메일 형식이 올바르지 않습니다.", field(notEmail.body(), "message"));

		assertNotNull(login("hwaju@test.com"), "보통 이메일은 그대로 로그인");
	}

	@Test
	void 짐_목록은_50개까지만_받는다() throws Exception {
		String token = login("hwaju@test.com");
		StringJoiner items = new StringJoiner(",");
		for (int i = 0; i < 51; i++) {
			items.add(P4RoundTripRegistrationTest.cargo("화물" + i, 0, 1, 10, "[]").strip());
		}
		Res create = post("/api/requests", P4RoundTripRegistrationTest.request(false, "ONE_WAY", 1, items.toString()), token);
		assertEquals(400, create.status(), create.body());
		assertEquals("화물은 최대 50개까지 입력할 수 있습니다.", field(create.body(), "message"));

		Res quote = post("/api/requests/quotes", "{\"routeId\":\"00000000-0000-0000-0000-000000000000\","
				+ "\"pricing\":{\"requiredTonnage\":5,\"requiredVehicleType\":\"CARGO\",\"cargoTemperature\":\"AMBIENT\","
				+ "\"fragile\":false,\"urgent\":false,\"vehicleCount\":1},\"cargoItems\":[" + items + "]}", token);
		assertEquals(400, quote.status(), quote.body());
		assertEquals("화물은 최대 50개까지 입력할 수 있습니다.", field(quote.body(), "message"));
	}

	@Test
	void 메모와_화물_설명은_500자까지() throws Exception {
		String token = login("hwaju@test.com");
		String base = P4RoundTripRegistrationTest.request(false, "ONE_WAY", 1,
				P4RoundTripRegistrationTest.cargo("화물", 0, 1, 10, "[]"));
		String memo = "가".repeat(501);
		for (String[] c : new String[][] { { "pickupMemo", "상차지 메모는 500자 이하로 입력해 주세요." },
				{ "deliveryMemo", "하차지 메모는 500자 이하로 입력해 주세요." },
				{ "cargoDescription", "화물 설명은 500자 이하로 입력해 주세요." } }) {
			Res r = post("/api/requests", base.replaceFirst("\\{", "{\"" + c[0] + "\":\"" + memo + "\","), token);
			assertEquals(400, r.status(), c[0] + ": " + r.body());
			assertEquals(c[1], field(r.body(), "message"));
		}
	}

	@Test
	void 요청_본문이_1MB를_넘으면_413_차량_사진_API는_8MB까지() throws Exception {
		String big = "{\"email\":\"a@test.com\",\"password\":\"" + "x".repeat(1024 * 1024 + 10) + "\"}";
		Res login = post("/api/auth/login", big, null);
		assertEquals(413, login.status(), login.body());
		assertEquals("요청 내용이 너무 큽니다.", field(login.body(), "message"));

		// 길이를 안 밝히고(chunked) 보내도 읽는 도중에 막힘
		HttpResponse<String> chunked = HttpClient.newHttpClient().send(HttpRequest
				.newBuilder(URI.create("http://localhost:" + port + "/api/auth/login"))
				.header("Content-Type", "application/json")
				.POST(HttpRequest.BodyPublishers.ofInputStream(
						() -> new ByteArrayInputStream(big.getBytes(StandardCharsets.UTF_8))))
				.build(), HttpResponse.BodyHandlers.ofString());
		assertEquals(413, chunked.statusCode(), chunked.body());

		// 회사 차량 등록은 사진 때문에 8MB 까지 받음 → 1.5MB 는 본문 크기로 막히지 않고 사진 검사에서 400
		String token = login("hwaju@test.com");
		String photo = "{\"photoData\":\"data:image/gif;base64," + "A".repeat(1536 * 1024)
				+ "\",\"plate\":\"경기82바1234\",\"type\":\"CARGO\",\"tonnage\":2.5,\"status\":\"AVAILABLE\"}";
		Res vehicle = post("/api/companies/me/vehicles", photo, token);
		assertEquals(400, vehicle.status(), vehicle.body());
		assertEquals("차량 사진은 JPG 또는 PNG 파일로 선택해 주세요.", field(vehicle.body(), "message"));
	}
}
