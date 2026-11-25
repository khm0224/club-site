package com.bootcamp.backend.file;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.zip.CRC32;

import javax.imageio.ImageIO;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import com.bootcamp.backend.common.exception.BusinessException;

/** 3차 A1 · 02 SD1 · 03 OA8: 사진 검사 · 512px · 회전 · 메타 정보 제거 (서버 없이 도는 단위 테스트) */
class ProfileImageProcessorTest {

	private final ProfileImageProcessor processor = new ProfileImageProcessor();

	@Test
	void 큰_PNG는_긴_변_512px_JPEG_한_장으로() throws Exception {
		var r = processor.process(image("png", 2000, 1000, Color.BLUE));
		assertEquals("jpg", r.extension());
		assertEquals("image/jpeg", r.contentType());
		assertEquals(512, r.width());
		assertEquals(256, r.height());
		assertEquals(0xFF, r.bytes()[0] & 0xFF, "JPEG 로 저장");
		assertEquals(0xD8, r.bytes()[1] & 0xFF);
		BufferedImage back = ImageIO.read(new ByteArrayInputStream(r.bytes()));
		assertEquals(512, back.getWidth());
	}

	@Test
	void 작은_사진은_키우지_않는다() throws Exception {
		var r = processor.process(image("jpg", 100, 50, Color.GREEN));
		assertEquals(100, r.width());
		assertEquals(50, r.height());
	}

	@Test
	void 세로_사진도_긴_변이_512px() throws Exception {
		var r = processor.process(image("jpg", 900, 3000, Color.GRAY));
		assertEquals(512, r.height());
		assertTrue(r.width() < 200);
	}

	@Test
	void 이름만_jpg인_글자_파일은_거절() {
		assertBad(ProfileImageProcessor.NOT_IMAGE, "안녕하세요 이건 사진이 아닙니다".getBytes(StandardCharsets.UTF_8));
	}

	@Test
	void GIF는_거절() throws Exception {
		assertBad(ProfileImageProcessor.NOT_IMAGE, image("gif", 50, 50, Color.RED));
	}

	@Test
	void 빈_파일과_10MB_초과는_거절() {
		assertBad(ProfileImageProcessor.EMPTY, new byte[0]);
		assertBad(ProfileImageProcessor.TOO_LARGE, new byte[ProfileImageProcessor.MAX_BYTES + 1]);
	}

	@Test
	void 파일은_작아도_픽셀이_너무_많으면_펼치기_전에_거절() {
		// 머리 정보만 30000 × 30000 인 PNG (수십 바이트). 펼치면 수 GB → 읽기 전에 막아야 함
		assertBad(ProfileImageProcessor.TOO_MANY_PIXELS, pngHeaderOnly(30_000, 30_000));
	}

	@Test
	void 깨진_JPEG는_거절() {
		byte[] broken = { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 16, 1, 2, 3, 4, 5 };
		BusinessException e = assertThrows(BusinessException.class, () -> processor.process(broken));
		assertEquals(HttpStatus.BAD_REQUEST, e.getStatus());
	}

	@Test
	void 휴대폰_회전_정보대로_바로_세운다() throws Exception {
		// 가로 200 × 세로 100, 왼쪽 절반 빨강 · 오른쪽 절반 검정. "시계 방향 90도 돌려서 보라"(6) 표시
		BufferedImage src = new BufferedImage(200, 100, BufferedImage.TYPE_INT_RGB);
		Graphics2D g = src.createGraphics();
		g.setColor(Color.RED);
		g.fillRect(0, 0, 100, 100);
		g.setColor(Color.BLACK);
		g.fillRect(100, 0, 100, 100);
		g.dispose();
		byte[] jpeg = withOrientation(encode(src, "jpg"), 6);
		assertEquals(6, ExifOrientation.read(jpeg));

		var r = processor.process(jpeg);
		assertEquals(100, r.width(), "세로로 섬");
		assertEquals(200, r.height());
		BufferedImage out = ImageIO.read(new ByteArrayInputStream(r.bytes()));
		assertTrue(isRed(out.getRGB(50, 20)), "왼쪽(빨강)이 위로 감");
		assertFalse(isRed(out.getRGB(50, 180)), "오른쪽(검정)이 아래로 감");
	}

	@Test
	void 저장한_사진에는_EXIF가_남지_않는다() throws Exception {
		byte[] jpeg = withOrientation(image("jpg", 300, 300, Color.ORANGE), 1);
		assertTrue(contains(jpeg, "Exif"));
		var r = processor.process(jpeg);
		assertFalse(contains(r.bytes(), "Exif"), "다시 그린 JPEG 에는 메타 정보 없음");
	}

	@Test
	void 회전_정보가_없으면_1() throws Exception {
		assertEquals(1, ExifOrientation.read(image("jpg", 10, 10, Color.WHITE)));
		assertEquals(1, ExifOrientation.read(image("png", 10, 10, Color.WHITE)));
	}

	@Test
	void 회전_8가지_모두_크기가_맞다() {
		BufferedImage src = new BufferedImage(40, 10, BufferedImage.TYPE_INT_RGB);
		for (int o = 1; o <= 8; o++) {
			BufferedImage out = ProfileImageProcessor.applyOrientation(src, o);
			boolean swap = o >= 5;
			assertEquals(swap ? 10 : 40, out.getWidth(), "orientation " + o);
			assertEquals(swap ? 40 : 10, out.getHeight(), "orientation " + o);
		}
		assertEquals(src, ProfileImageProcessor.applyOrientation(src, 99), "모르는 값이면 그대로");
	}

	@Test
	void 처리가_시간_한도를_넘으면_400으로_끝낸다() throws Exception {
		// REPORT 24: 한도를 아주 짧게 둔 처리기로 큰 무늬 사진 → 기다리지 않고 바로 400
		BufferedImage img = new BufferedImage(1400, 1400, BufferedImage.TYPE_INT_RGB); // 무늬 PNG 약 6MB (10MB 한도 안)
		var random = new java.util.Random(1);
		for (int y = 0; y < img.getHeight(); y++) {
			for (int x = 0; x < img.getWidth(); x++) {
				img.setRGB(x, y, random.nextInt());
			}
		}
		byte[] noisy = encode(img, "png");
		var slow = new ProfileImageProcessor(java.time.Duration.ofMillis(1));
		long started = System.nanoTime();
		BusinessException e = assertThrows(BusinessException.class, () -> slow.process(noisy));
		assertEquals(HttpStatus.BAD_REQUEST, e.getStatus());
		assertEquals(ProfileImageProcessor.TOO_SLOW, e.getMessage());
		assertTrue(System.nanoTime() - started < java.time.Duration.ofSeconds(2).toNanos(), "한도가 지나면 바로 돌아옴");
		slow.shutdown();

		// 보통 한도에서는 같은 사진도 그대로 처리
		assertEquals(512, processor.process(noisy).width());
	}

	// ===== 도우미 =====

	private void assertBad(String message, byte[] input) {
		BusinessException e = assertThrows(BusinessException.class, () -> processor.process(input));
		assertEquals(HttpStatus.BAD_REQUEST, e.getStatus());
		assertEquals(message, e.getMessage());
	}

	private static byte[] image(String format, int w, int h, Color color) throws Exception {
		BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
		Graphics2D g = img.createGraphics();
		g.setColor(color);
		g.fillRect(0, 0, w, h);
		g.dispose();
		return encode(img, format);
	}

	private static byte[] encode(BufferedImage img, String format) throws Exception {
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		assertTrue(ImageIO.write(img, format, out), format + " 쓰기 도구 없음");
		return out.toByteArray();
	}

	/** JPEG 의 맨 앞(SOI 바로 뒤)에 Orientation 하나만 든 EXIF(APP1) 구간을 끼움 */
	private static byte[] withOrientation(byte[] jpeg, int orientation) {
		byte[] tiff = {
				'M', 'M', 0, 42, 0, 0, 0, 8, // 큰 끝 순서, IFD0 위치 8
				0, 1, // 항목 1개
				0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, (byte) orientation, 0, 0, // 0x0112 SHORT 1개
				0, 0, 0, 0 }; // 다음 IFD 없음
		byte[] exif = "Exif\0\0".getBytes(StandardCharsets.ISO_8859_1);
		int len = 2 + exif.length + tiff.length;
		ByteBuffer buf = ByteBuffer.allocate(jpeg.length + 2 + len);
		buf.put(jpeg, 0, 2);
		buf.put((byte) 0xFF).put((byte) 0xE1).put((byte) (len >> 8)).put((byte) len);
		buf.put(exif).put(tiff);
		buf.put(jpeg, 2, jpeg.length - 2);
		return buf.array();
	}

	/** PNG 서명 + 가로 · 세로만 적힌 IHDR (이미지 데이터 없음) */
	private static byte[] pngHeaderOnly(int w, int h) {
		ByteBuffer ihdr = ByteBuffer.allocate(17);
		ihdr.put("IHDR".getBytes(StandardCharsets.US_ASCII)).putInt(w).putInt(h)
				.put((byte) 8).put((byte) 2).put((byte) 0).put((byte) 0).put((byte) 0);
		CRC32 crc = new CRC32();
		crc.update(ihdr.array());
		ByteBuffer png = ByteBuffer.allocate(8 + 4 + 17 + 4);
		png.put(new byte[] { (byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n' });
		png.putInt(13).put(ihdr.array()).putInt((int) crc.getValue());
		return png.array();
	}

	private static boolean isRed(int rgb) {
		int r = (rgb >> 16) & 0xFF, g = (rgb >> 8) & 0xFF, b = rgb & 0xFF;
		return r > 180 && g < 80 && b < 80;
	}

	private static boolean contains(byte[] haystack, String needle) {
		return new String(haystack, StandardCharsets.ISO_8859_1).contains(needle);
	}
}
