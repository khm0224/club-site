package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

import javax.imageio.ImageIO;

import org.junit.jupiter.api.Test;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import com.bootcamp.backend.support.Ver18Database;
import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * 3차 A1 기사 프로필 사진 API (2단계).
 * 올리기 · 바꾸기 · 지우기 / 보기 권한 / 잘못된 파일 거절. 사진은 테스트용 임시 폴더에 저장 (내 PC 의 업로드 폴더를 건드리지 않음)
 */
class P3ProfileImageTests extends Ver18SpringTest {

	private static final Path UPLOAD_DIR = createTempDir();
	private static final String URL_PATTERN = "/api/files/profile/[0-9a-f]{32}\\.jpg";
	private static final String UPLOAD = "/api/drivers/me/profile-image";
	/**
	 * P6RatingTests 와 같은 모양의 화물 요청 (화주 hwaju, 기사 choi 가 지원 가능한 조건).
	 * 날짜는 다른 테스트(2099-01-03)와 겹치지 않게 → choi 의 일정 겹침 검사에 걸리지 않음
	 */
	private static final String REQUEST = """
			{
			  "title": "[A1] 사진 테스트",
			  "pickupAddress": "경기 평택시 포승읍 평택항로 100", "pickupZonecode": "17711",
			  "pickupSido": "경기", "pickupSigungu": "평택시", "pickupLat": 36.9921, "pickupLng": 127.1129,
			  "pickupContactName": "박상차", "pickupContactPhone": "010-4000-0001",
			  "pickupAt": "2098-06-05T09:00:00",
			  "deliveryAddress": "서울 성동구 성수이로 50", "deliveryZonecode": "04790",
			  "deliverySido": "서울", "deliverySigungu": "성동구", "deliveryLat": 37.5446, "deliveryLng": 127.0557,
			  "deliveryContactName": "최하차", "deliveryContactPhone": "010-4000-0002",
			  "deliveryDueAt": "2098-06-05T12:00:00",
			  "cargoType": "GENERAL_GOODS", "cargoPackagingType": "PALLET", "cargoQuantity": 2, "cargoWeightKg": 500,
			  "cargoTemperature": "AMBIENT", "excludedCargoConfirmed": true,
			  "requiredVehicleType": "CARGO", "requiredTonnage": 5.0, "distanceKm": 80,
			  "paymentMethod": "RECEIPT"
			}
			""";

	private final HttpClient http = HttpClient.newHttpClient();

	@DynamicPropertySource
	static void uploadDir(DynamicPropertyRegistry registry) {
		registry.add("app.upload.dir", UPLOAD_DIR::toString);
	}

	@Test
	void 기사가_사진을_올리고_바꾸고_지운다() throws Exception {
		Driver me = newDriver();

		Up first = upload(me.token(), "photo.png", "image/png", image("png", 1024, 512));
		assertEquals(200, first.status(), first.body());
		String url1 = field(first.body(), "profileImageUrl");
		assertTrue(url1.matches(URL_PATTERN), "서버가 만든 무작위 주소: " + url1);
		assertEquals(key(url1), profilePath(me.userId()), "DB 에는 주소가 아니라 저장 key");

		Bytes shown = download(url1, me.token());
		assertEquals(200, shown.status());
		assertEquals("image/jpeg", shown.contentType());
		assertEquals(0xFF, shown.body()[0] & 0xFF, "JPEG 로 바뀌어 저장");
		assertEquals(512, ImageIO.read(new java.io.ByteArrayInputStream(shown.body())).getWidth(), "긴 쪽 512px");
		assertEquals("nosniff", shown.nosniff());
		assertTrue(shown.cacheControl().contains("private") && shown.cacheControl().contains("max-age"),
				"브라우저에만 보관: " + shown.cacheControl());

		Up second = upload(me.token(), "photo2.jpg", "image/jpeg", image("jpg", 300, 600));
		assertEquals(200, second.status(), second.body());
		String url2 = field(second.body(), "profileImageUrl");
		assertNotEquals(url1, url2, "바꾸면 새 이름");
		assertEquals(404, download(url1, me.token()).status(), "예전 사진은 지워짐");
		assertFalse(Files.exists(UPLOAD_DIR.resolve(key(url1))), "예전 파일도 폴더에서 삭제");
		assertEquals(200, download(url2, me.token()).status());

		Res removed = request("DELETE", UPLOAD, null, "Authorization", "Bearer " + me.token());
		assertEquals(200, removed.status(), removed.body());
		assertNull(profilePath(me.userId()), "DB 도 비움");
		assertEquals(404, download(url2, me.token()).status());
		assertFalse(Files.exists(UPLOAD_DIR.resolve(key(url2))));

		Res again = request("DELETE", UPLOAD, null, "Authorization", "Bearer " + me.token());
		assertEquals(200, again.status(), "사진이 없어도 지우기는 성공: " + again.body());
	}

	@Test
	void 로그인한_사람은_볼_수_있고_로그인_없이는_401() throws Exception {
		Driver me = newDriver();
		String url = field(upload(me.token(), "a.png", "image/png", image("png", 50, 50)).body(), "profileImageUrl");

		assertEquals(200, download(url, login("hwaju@test.com")).status(), "화주도 지원자 사진을 봐야 함");
		assertEquals(401, download(url, null).status());
	}

	@Test
	void 화주는_사진을_올릴_수_없다() throws Exception {
		Up r = upload(login("hwaju@test.com"), "a.png", "image/png", image("png", 50, 50));
		assertEquals(403, r.status(), r.body());
	}

	@Test
	void 잘못된_파일은_한국어_400() throws Exception {
		Driver me = newDriver();

		Up text = upload(me.token(), "photo.jpg", "image/jpeg", "사진 아님".getBytes(StandardCharsets.UTF_8));
		assertEquals(400, text.status(), text.body());
		assertEquals("JPG 또는 PNG 사진만 올릴 수 있습니다.", field(text.body(), "message"), "이름이 .jpg 여도 내용으로 판단");

		Up gif = upload(me.token(), "a.gif", "image/gif", image("gif", 50, 50));
		assertEquals(400, gif.status(), gif.body());

		Up big = upload(me.token(), "big.jpg", "image/jpeg", new byte[10 * 1024 * 1024 + 1]);
		assertEquals(400, big.status(), big.body());
		assertEquals("사진은 10MB 이하로 올려 주세요.", field(big.body(), "message"));

		Up noFile = multipart(me.token(), "other", "a.png", "image/png", image("png", 10, 10));
		assertEquals(400, noFile.status(), noFile.body());
		assertEquals("사진을 선택해 주세요.", field(noFile.body(), "message"));

		Res json = request("POST", UPLOAD, "{}", "Authorization", "Bearer " + me.token());
		assertEquals(400, json.status(), json.body());

		assertNull(profilePath(me.userId()), "실패하면 DB 그대로");
	}

	@Test
	void 짐작한_주소는_404() throws Exception {
		String token = login("hwaju@test.com");
		assertEquals(404, download("/api/files/profile/" + "0".repeat(32) + ".jpg", token).status());
		assertEquals(404, download("/api/files/profile/secret.txt", token).status());
		int escape = download("/api/files/profile/..%2F..%2Fsecret.jpg", token).status();
		assertTrue(escape == 400 || escape == 404, "경로 벗어나기는 400 또는 404: " + escape);
	}

	// ===== 3단계: 다른 응답에 사진 주소 + 탈퇴 =====

	@Test
	void 내_정보에_내_사진_주소가_나온다() throws Exception {
		Driver me = newDriver();
		assertEquals("null", field(get("/api/users/me", me.token()).body(), "profileImageUrl"), "사진 없으면 null");

		String url = field(upload(me.token(), "a.png", "image/png", image("png", 60, 60)).body(), "profileImageUrl");
		assertEquals(url, field(get("/api/users/me", me.token()).body(), "profileImageUrl"));
	}

	@Test
	void 화주가_보는_지원자_목록과_요청_상세에_기사_사진이_나온다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		String shipmentId = field(post("/api/requests", REQUEST, shipper).body(), "shipmentId");
		String assignmentId = null;
		try {
			String url = field(upload(driver, "choi.png", "image/png", image("png", 80, 80)).body(), "profileImageUrl");

			Res apply = post("/api/requests/" + shipmentId + "/applications", "{}", driver);
			assertEquals(201, apply.status(), apply.body());
			Res applicants = get("/api/requests/" + shipmentId + "/applications", shipper);
			assertEquals(200, applicants.status(), applicants.body());
			assertEquals(url, field(applicants.body(), "profileImageUrl"), "지원자 목록의 기사 사진");

			Res select = post("/api/applications/" + field(apply.body(), "shipmentApplicationId") + "/select", "{}",
					shipper);
			assertEquals(200, select.status(), select.body());
			assignmentId = field(select.body(), "shipmentAssignmentId");
			Res detail = get("/api/requests/" + shipmentId, shipper);
			assertEquals(200, detail.status(), detail.body());
			assertEquals(url, field(detail.body(), "driverProfileImageUrl"), "요청 상세의 배차 기사 사진");
		} finally {
			// 정리: 기사가 배차 거절 → 화주가 요청 취소 → 사진 삭제 (choi 를 쓰는 뒤 테스트가 영향받지 않게)
			if (assignmentId != null) {
				post("/api/assignments/" + assignmentId + "/reject", "{\"reason\":\"A1 사진 테스트 정리\"}", driver);
			}
			post("/api/requests/" + shipmentId + "/cancel", "{\"reason\":\"A1 사진 테스트 정리\"}", shipper);
			request("DELETE", UPLOAD, null, "Authorization", "Bearer " + driver);
		}
	}

	@Test
	void 탈퇴하면_사진_파일도_지운다() throws Exception {
		Driver me = newDriver();
		String url = field(upload(me.token(), "a.png", "image/png", image("png", 60, 60)).body(), "profileImageUrl");
		assertTrue(Files.exists(UPLOAD_DIR.resolve(key(url))));

		Res r = post("/api/users/me/withdraw", "{\"password\":\"password123\"}", me.token());
		assertEquals(200, r.status(), r.body());
		assertNull(profilePath(me.userId()), "DB 에서 비움");
		assertFalse(Files.exists(UPLOAD_DIR.resolve(key(url))), "탈퇴가 저장된 뒤 파일 삭제");
	}

	@Test
	void 탈퇴가_막히면_사진은_그대로() throws Exception {
		Driver me = newDriver();
		String url = field(upload(me.token(), "a.png", "image/png", image("png", 60, 60)).body(), "profileImageUrl");

		Res r = post("/api/users/me/withdraw", "{\"password\":\"wrong-password\"}", me.token());
		assertEquals(400, r.status(), r.body());
		assertEquals(key(url), profilePath(me.userId()));
		assertTrue(Files.exists(UPLOAD_DIR.resolve(key(url))), "탈퇴 실패면 파일도 남음");
	}

	// ===== 도우미 =====

	private record Driver(long userId, String token) {
	}

	/** 올리기 응답 (Ver18SpringTest.Res 는 생성자가 protected 라 여기서 못 만듦) */
	private record Up(int status, String body) {
	}

	private record Bytes(int status, byte[] body, String contentType, String cacheControl, String nosniff) {
	}

	private Driver newDriver() throws Exception {
		String email = "a1-photo-" + System.nanoTime() + "@test.com";
		Res r = post("/api/auth/signup/driver", "{\"email\":\"" + email + "\",\"password\":\"password123\","
				+ "\"name\":\"사진기사\",\"licenseNumber\":\"12-" + System.nanoTime() % 1_000_000
				+ "\",\"agreeTerms\":true,\"agreePrivacy\":true}", null);
		assertEquals(201, r.status(), r.body());
		String token = login(email);
		long userId = Long.parseLong(rows("select user_id from users where lower(email) = lower('" + email + "')").get(0));
		return new Driver(userId, token);
	}

	private Up upload(String token, String filename, String contentType, byte[] bytes) throws Exception {
		return multipart(token, "file", filename, contentType, bytes);
	}

	/** multipart/form-data 로 파일 한 개를 partName 칸에 담아 보냄 */
	private Up multipart(String token, String partName, String filename, String contentType, byte[] bytes)
			throws Exception {
		String boundary = "----a1" + System.nanoTime();
		ByteArrayOutputStream body = new ByteArrayOutputStream();
		body.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + partName + "\"; filename=\""
				+ filename + "\"\r\nContent-Type: " + contentType + "\r\n\r\n").getBytes(StandardCharsets.UTF_8));
		body.write(bytes);
		body.write(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
		var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + UPLOAD))
				.header("Content-Type", "multipart/form-data; boundary=" + boundary)
				.POST(HttpRequest.BodyPublishers.ofByteArray(body.toByteArray()));
		if (token != null) {
			b.header("Authorization", "Bearer " + token);
		}
		HttpResponse<String> r = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
		return new Up(r.statusCode(), r.body());
	}

	private Bytes download(String path, String token) throws IOException, InterruptedException {
		var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).GET();
		if (token != null) {
			b.header("Authorization", "Bearer " + token);
		}
		HttpResponse<byte[]> r = http.send(b.build(), HttpResponse.BodyHandlers.ofByteArray());
		return new Bytes(r.statusCode(), r.body(), r.headers().firstValue("Content-Type").orElse(""),
				String.join(",", r.headers().allValues("Cache-Control")),
				r.headers().firstValue("X-Content-Type-Options").orElse(""));
	}

	/** /api/files/profile/x.jpg → profile/x.jpg */
	private static String key(String url) {
		return url.substring("/api/files/".length());
	}

	private static String profilePath(long userId) throws SQLException {
		return rows("select profile_image_path from drivers where user_id = " + userId).get(0);
	}

	private static byte[] image(String format, int width, int height) throws IOException {
		BufferedImage img = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
		Graphics2D g = img.createGraphics();
		g.setColor(Color.ORANGE);
		g.fillRect(0, 0, width, height);
		g.dispose();
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		assertTrue(ImageIO.write(img, format, out), format + " 쓰기 도구 없음");
		return out.toByteArray();
	}

	private static List<String> rows(String sql) throws SQLException {
		try (Connection c = Ver18Database.get().getPostgresDatabase().getConnection();
				var rs = c.createStatement().executeQuery(sql)) {
			List<String> out = new ArrayList<>();
			while (rs.next()) {
				out.add(rs.getString(1));
			}
			return out;
		}
	}

	private static Path createTempDir() {
		try {
			return Files.createTempDirectory("a1-photo-test");
		} catch (IOException e) {
			throw new IllegalStateException(e);
		}
	}
}
