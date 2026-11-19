package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Random;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Stream;

import javax.imageio.ImageIO;

import org.junit.jupiter.api.Test;

/**
 * 기사 프로필 사진 API (3차 A1 + 02_보안 SD1): 올리기 · 내려받기 · 교체 · 지우기 · 탈퇴, 서버가 믿지 않고 검사하는 규칙.
 * 사진은 선정 목록 · 요청 상세에서 화주가 보는 것이 핵심이라 그 응답에 주소가 실리는지도 확인.
 */
class ProfileImageApiTest extends ReportTestBase {

	private static final AtomicInteger SEQ = new AtomicInteger(1000);
	private final HttpClient http = HttpClient.newHttpClient();

	// ===== 도우미 =====

	private static byte[] image(int w, int h, String format) throws IOException {
		BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
		Graphics2D g = img.createGraphics();
		g.setColor(new Color(60, 140, 90));
		g.fillRect(0, 0, w, h);
		g.setColor(Color.ORANGE);
		g.fillOval(w / 4, h / 4, w / 2, h / 2);
		g.dispose();
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		ImageIO.write(img, format, out);
		return out.toByteArray();
	}

	private record Bin(int status, byte[] body, HttpResponse<byte[]> raw) {
		String text() {
			return new String(body, StandardCharsets.UTF_8);
		}

		String header(String name) {
			return raw.headers().firstValue(name).orElse(null);
		}
	}

	/** multipart 한 칸(file)을 직접 만들어 보냄. 파일 이름 · 형식을 보낸 쪽이 마음대로 적을 수 있다는 것을 그대로 재현 */
	private Bin upload(String token, String partName, String filename, String contentType, byte[] data) throws Exception {
		String boundary = "----t" + UUID.randomUUID();
		ByteArrayOutputStream body = new ByteArrayOutputStream();
		body.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + partName + "\"; filename=\"" + filename + "\"\r\nContent-Type: "
				+ contentType + "\r\n\r\n").getBytes(StandardCharsets.UTF_8));
		body.write(data);
		body.write(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
		var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/drivers/me/profile-image"))
				.header("Content-Type", "multipart/form-data; boundary=" + boundary).POST(HttpRequest.BodyPublishers.ofByteArray(body.toByteArray()));
		return exchange(b, token);
	}

	private Bin uploadOk(String token, byte[] data) throws Exception {
		return upload(token, "file", "photo.png", "image/png", data);
	}

	private Bin binaryGet(String path, String token) throws Exception {
		return exchange(HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).GET(), token);
	}

	private Bin binaryDelete(String path, String token) throws Exception {
		return exchange(HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).DELETE(), token);
	}

	private Bin exchange(HttpRequest.Builder b, String token) throws Exception {
		if (token != null) {
			b.header("Authorization", "Bearer " + token);
		}
		HttpResponse<byte[]> r = http.send(b.build(), HttpResponse.BodyHandlers.ofByteArray());
		return new Bin(r.statusCode(), r.body(), r);
	}

	private String photoUrl(Bin uploaded) {
		assertEquals(200, uploaded.status(), uploaded.text());
		return field(uploaded.text(), "profileImageUrl");
	}

	private Path fileOf(String url) {
		return UPLOAD_DIR.resolve("profile").resolve(url.substring(url.lastIndexOf('/') + 1) + ".jpg");
	}

	private String storedKey(String email) {
		return jdbc.queryForObject(
				"select d.profile_image_path from drivers d join users u on u.user_id = d.user_id where u.email = ?", String.class, email);
	}

	/** 다른 테스트와 겹치지 않게, 사진만 확인할 새 기사 한 명 (승인 · 운행 가능, 비밀번호 password123) */
	private String newDriverEmail() {
		int n = SEQ.incrementAndGet();
		String email = "a1-" + n + "@test.com";
		Long userId = jdbc.queryForObject("""
				insert into users (email, password_hash, name, phone, phone_verified_at, is_driver, terms_agreed_at, terms_version,
				                   privacy_agreed_at, privacy_version, created_at)
				select ?, password_hash, ?, phone, phone_verified_at, true, terms_agreed_at, terms_version, privacy_agreed_at, privacy_version, localtimestamp
				from users where email = 'choi@test.com'
				returning user_id""", Long.class, email, "사진기사" + n);
		jdbc.update("""
				insert into drivers (user_id, main_location, license_number, license_expiry_date, freight_certificate_number,
				                     operates_independently, verification_status, verified_at, is_drivable, created_at)
				values (?, '경기', ?, current_date + 400, ?, false, 'APPROVED', localtimestamp, true, localtimestamp)""",
				userId, "A1-LIC-" + n, "A1-CERT-" + n);
		return email;
	}

	// ===== 올리기 · 내려받기 =====

	@Test
	void 기사가_올리면_줄인_JPEG로_저장되고_주소로_내려받을_수_있다() throws Exception {
		String email = newDriverEmail();
		String driver = login(email);

		Bin up = uploadOk(driver, image(1600, 1000, "png"));
		String url = photoUrl(up);
		assertTrue(url.matches("/api/files/profile/[0-9a-f-]{36}"), url);

		// DB 에는 서버가 만든 key, 파일은 업로드 폴더 안에
		String key = storedKey(email);
		assertTrue(key.matches("profile/[0-9a-f-]{36}\\.jpg"), key);
		assertTrue(url.endsWith(key.substring("profile/".length(), key.length() - 4)));
		assertTrue(Files.isRegularFile(fileOf(url)));

		Bin down = binaryGet(url, driver);
		assertEquals(200, down.status());
		assertEquals("image/jpeg", down.header("Content-Type"));
		assertEquals("nosniff", down.header("X-Content-Type-Options"));
		assertTrue(down.header("Cache-Control").contains("private"), down.header("Cache-Control"));
		BufferedImage img = ImageIO.read(new ByteArrayInputStream(down.body()));
		assertEquals(512, img.getWidth());
		assertEquals(320, img.getHeight());

		// 내 정보에도 같은 주소
		Res me = get("/api/users/me", driver);
		assertEquals(200, me.status());
		assertEquals(url, field(me.body(), "profileImageUrl"));
	}

	@Test
	void 로그인한_다른_사용자도_주소를_알면_볼_수_있다_로그인_없이는_못_본다() throws Exception {
		String driver = login(newDriverEmail());
		String url = photoUrl(uploadOk(driver, image(300, 300, "png")));

		assertEquals(200, binaryGet(url, login("hwaju@test.com")).status(), "화주(선정 목록에서 주소를 받은 사람)는 봄");
		assertEquals(401, binaryGet(url, null).status());
	}

	@Test
	void 화주는_올리거나_지울_수_없고_로그인_없이도_못_올린다() throws Exception {
		assertEquals(403, uploadOk(login("hwaju@test.com"), image(100, 100, "png")).status());
		assertEquals(403, binaryDelete("/api/drivers/me/profile-image", login("hwaju@test.com")).status());
		assertEquals(401, uploadOk(null, image(100, 100, "png")).status());
		assertEquals(401, binaryDelete("/api/drivers/me/profile-image", null).status());
	}

	@Test
	void 파일_이름이_이상해도_저장_이름은_서버가_정한_무작위_값이다() throws Exception {
		String email = newDriverEmail();
		String driver = login(email);
		String url = photoUrl(upload(driver, "file", "../../evil.jsp", "text/html", image(200, 200, "png")));

		String key = storedKey(email);
		assertTrue(key.matches("profile/[0-9a-f-]{36}\\.jpg"), key);
		assertTrue(Files.isRegularFile(fileOf(url)));
		// 업로드 폴더 밖 · 안 어디에도 보낸 이름의 파일이 없음
		assertFalse(Files.exists(UPLOAD_DIR.resolve("evil.jsp")));
		assertFalse(Files.exists(UPLOAD_DIR.getParent().resolve("evil.jsp")));
		try (Stream<Path> files = Files.walk(UPLOAD_DIR)) {
			assertEquals(0, files.filter(p -> p.getFileName().toString().contains("evil")).count());
		}
		assertEquals("image/jpeg", binaryGet(url, driver).header("Content-Type"), "보낸 쪽이 text/html 이라 해도 내려줄 때는 jpeg");
	}

	// ===== 거절 =====

	@Test
	void 잘못된_파일은_모두_400이고_저장된_것이_없다() throws Exception {
		String email = newDriverEmail();
		String driver = login(email);

		byte[] big = new byte[6 * 1024 * 1024];
		new Random(7).nextBytes(big);
		Bin tooBig = upload(driver, "file", "big.png", "image/png", big);
		assertEquals(400, tooBig.status());
		assertTrue(tooBig.text().contains("5MB"), tooBig.text());

		Bin gif = upload(driver, "file", "a.png", "image/png", image(60, 60, "gif"));
		assertEquals(400, gif.status());
		assertTrue(gif.text().contains("JPG 또는 PNG"), gif.text());

		Bin text = upload(driver, "file", "me.jpg", "image/jpeg", "이름만 사진".getBytes(StandardCharsets.UTF_8));
		assertEquals(400, text.status());
		assertTrue(text.text().contains("JPG 또는 PNG"), text.text());

		BufferedImage huge = new BufferedImage(5100, 5100, BufferedImage.TYPE_BYTE_GRAY);
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		ImageIO.write(huge, "png", out);
		Bin pixels = upload(driver, "file", "huge.png", "image/png", out.toByteArray());
		assertEquals(400, pixels.status());
		assertTrue(pixels.text().contains("너무 큽니다"), pixels.text());

		Bin empty = upload(driver, "file", "e.png", "image/png", new byte[0]);
		assertEquals(400, empty.status());

		Bin wrongPart = upload(driver, "photo", "a.png", "image/png", image(60, 60, "png"));
		assertEquals(400, wrongPart.status());
		assertTrue(wrongPart.text().contains("사진 파일을 선택"), wrongPart.text());

		assertNull(storedKey(email));
		try (Stream<Path> files = Files.walk(UPLOAD_DIR)) {
			// 이 기사의 것은 없음 (다른 테스트가 올린 파일은 있을 수 있어 이름 모양만 확인)
			assertEquals(0, files.filter(Files::isRegularFile).filter(p -> p.getFileName().toString().contains("evil")).count());
		}
	}

	@Test
	void 사진이_아닌_글자_본문으로_보내도_400() throws Exception {
		String driver = login(newDriverEmail());
		Res r = post("/api/drivers/me/profile-image", "{\"file\":\"x\"}", driver);
		assertEquals(400, r.status(), r.body());
	}

	// ===== 교체 · 지우기 =====

	@Test
	void 새로_올리면_주소가_바뀌고_옛_사진은_지워진다() throws Exception {
		String email = newDriverEmail();
		String driver = login(email);
		String first = photoUrl(uploadOk(driver, image(400, 400, "png")));
		Path firstFile = fileOf(first);
		assertTrue(Files.isRegularFile(firstFile));

		String second = photoUrl(uploadOk(driver, image(500, 300, "png")));
		assertNotEquals(first, second);
		assertFalse(Files.exists(firstFile), "옛 파일 삭제");
		assertTrue(Files.isRegularFile(fileOf(second)));
		assertEquals(404, binaryGet(first, driver).status(), "옛 주소는 더 이상 열리지 않음");
		assertEquals(200, binaryGet(second, driver).status());
	}

	@Test
	void 지우면_칸_파일_주소가_모두_없어지고_두_번_지워도_괜찮다() throws Exception {
		String email = newDriverEmail();
		String driver = login(email);
		String url = photoUrl(uploadOk(driver, image(300, 300, "png")));
		Path file = fileOf(url);

		assertEquals(200, binaryDelete("/api/drivers/me/profile-image", driver).status());
		assertNull(storedKey(email));
		assertFalse(Files.exists(file));
		assertEquals(404, binaryGet(url, driver).status());
		assertEquals("null", field(get("/api/users/me", driver).body(), "profileImageUrl"));

		assertEquals(200, binaryDelete("/api/drivers/me/profile-image", driver).status(), "사진이 없어도 지우기는 통과");
	}

	// ===== 추측 · 옛 경로 =====

	@Test
	void 추측한_주소와_옛_uploads_경로는_열리지_않는다() throws Exception {
		String driver = login(newDriverEmail());
		photoUrl(uploadOk(driver, image(100, 100, "png")));

		for (String bad : new String[] { "/api/files/profile/1", "/api/files/profile/" + UUID.randomUUID(), "/api/files/profile/..%2F..%2Fapplication.properties",
				"/api/files/profile/ABCDEF12-0000-0000-0000-000000000000", "/uploads/profile/anything.jpg", "/uploads/../application.properties" }) {
			int status = binaryGet(bad, driver).status();
			assertTrue(status == 404 || status == 400 || status == 401 || status == 403, bad + " → " + status);
			assertNotEquals(200, status, bad);
		}
	}

	// ===== 화주가 보는 곳 =====

	@Test
	void 지원자_목록과_요청_상세에_기사_사진_주소가_실린다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com"); // CARGO 5톤 차량이 있는 기사
		String url = photoUrl(uploadOk(driver, image(300, 300, "png")));

		String shipmentId = newRequest(shipper, "CARGO");
		try {
			Res apply = post("/api/requests/" + shipmentId + "/applications", "{}", driver);
			assertEquals(201, apply.status(), apply.body());

			Res list = get("/api/requests/" + shipmentId + "/applications", shipper);
			assertEquals(200, list.status(), list.body());
			assertTrue(list.body().contains("\"profileImageUrl\":\"" + url + "\""), list.body());

			Res select = post("/api/applications/" + field(apply.body(), "shipmentApplicationId") + "/select", "{}", shipper);
			assertEquals(200, select.status(), select.body());

			Res detail = get("/api/requests/" + shipmentId, shipper);
			assertEquals(200, detail.status(), detail.body());
			assertTrue(detail.body().contains("\"driverProfileImageUrl\":\"" + url + "\""), detail.body());
		} finally {
			// 선정까지 했으므로 요청은 직접 취소하지 않고, 배차 · 요청 정리는 clearReports 에 맡김
			binaryDelete("/api/drivers/me/profile-image", driver); // 시드 기사에게 사진을 남기지 않음
		}
	}

	@Test
	void 사진이_없는_기사는_주소가_null이다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		binaryDelete("/api/drivers/me/profile-image", driver);
		String shipmentId = newRequest(shipper, "CARGO");
		try {
			assertEquals(201, post("/api/requests/" + shipmentId + "/applications", "{}", driver).status());
			Res list = get("/api/requests/" + shipmentId + "/applications", shipper);
			assertEquals(200, list.status(), list.body());
			assertEquals("null", field(list.body(), "profileImageUrl"));
		} finally {
			cancelRequest(shipper, shipmentId);
		}
	}

	// ===== 탈퇴 =====

	@Test
	void 기사가_탈퇴하면_사진_파일과_주소도_함께_사라진다() throws Exception {
		String email = newDriverEmail();
		long userId = userId(email); // 탈퇴하면 이메일이 바뀌므로 번호로 찾음
		String driver = login(email);
		String url = photoUrl(uploadOk(driver, image(300, 300, "png")));
		Path file = fileOf(url);
		assertTrue(Files.isRegularFile(file));

		Res withdraw = post("/api/users/me/withdraw", "{\"password\":\"password123\"}", driver);
		assertEquals(200, withdraw.status(), withdraw.body());

		assertFalse(Files.exists(file), "탈퇴하면 파일 삭제");
		assertNull(jdbc.queryForObject("select profile_image_path from drivers where user_id = ?", String.class, userId));
		assertEquals(404, binaryGet(url, login("hwaju@test.com")).status());
	}
}
