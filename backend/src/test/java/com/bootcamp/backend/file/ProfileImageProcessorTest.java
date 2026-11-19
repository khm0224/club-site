package com.bootcamp.backend.file;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Random;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import com.bootcamp.backend.common.exception.BusinessException;

/**
 * 프로필 사진 검사 · 줄이기 (3차 A1, 02_보안 SD1): 서버가 믿지 않고 읽어 보고 새로 그림.
 * 허용 목록(JPEG · PNG) · 5MB · 픽셀 수 · 긴 변 512px · 투명은 흰 바탕 · 파일 이름이나 보낸 쪽 형식은 안 봄.
 */
class ProfileImageProcessorTest {

	private static BufferedImage canvas(int w, int h, int type) {
		BufferedImage img = new BufferedImage(w, h, type);
		Graphics2D g = img.createGraphics();
		g.setColor(new Color(40, 120, 200));
		g.fillRect(0, 0, w, h);
		g.setColor(new Color(250, 200, 30));
		g.fillOval(w / 4, h / 4, Math.max(1, w / 2), Math.max(1, h / 2));
		g.dispose();
		return img;
	}

	private static byte[] encode(BufferedImage img, String format) throws IOException {
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		assertTrue(ImageIO.write(img, format, out), format + " 으로 못 씀");
		return out.toByteArray();
	}

	private static byte[] png(int w, int h) throws IOException {
		return encode(canvas(w, h, BufferedImage.TYPE_INT_ARGB), "png");
	}

	private static BufferedImage decode(byte[] bytes) throws IOException {
		return ImageIO.read(new ByteArrayInputStream(bytes));
	}

	private static String formatOf(byte[] bytes) throws IOException {
		try (ImageInputStream in = ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
			ImageReader r = ImageIO.getImageReaders(in).next();
			String name = r.getFormatName().toLowerCase();
			r.dispose();
			return name;
		}
	}

	private static BusinessException rejected(byte[] input) {
		BusinessException e = assertThrows(BusinessException.class, () -> ProfileImageProcessor.process(input));
		assertEquals(HttpStatus.BAD_REQUEST, e.getStatus());
		return e;
	}

	// ===== 통과 =====

	@Test
	void 큰_PNG는_긴_변_512로_줄인_JPEG로_다시_만든다() throws IOException {
		byte[] out = ProfileImageProcessor.process(png(1200, 800));
		assertEquals("jpeg", formatOf(out), "저장 형식은 늘 JPEG");
		BufferedImage img = decode(out);
		assertEquals(512, img.getWidth());
		assertEquals(Math.round(800 * 512.0 / 1200), img.getHeight(), "가로 세로 비율 유지");
	}

	@Test
	void 세로로_긴_사진도_긴_변이_512다() throws IOException {
		BufferedImage img = decode(ProfileImageProcessor.process(png(400, 1600)));
		assertEquals(512, img.getHeight());
		assertEquals(128, img.getWidth());
	}

	@Test
	void 이미_작은_사진은_크기를_그대로_두고_JPEG로_다시_만든다() throws IOException {
		byte[] in = png(200, 100);
		byte[] out = ProfileImageProcessor.process(in);
		BufferedImage img = decode(out);
		assertEquals(200, img.getWidth());
		assertEquals(100, img.getHeight());
		assertFalse(Arrays.equals(in, out), "원본 바이트를 그대로 저장하지 않음");
		assertEquals((byte) 0xFF, out[0]);
		assertEquals((byte) 0xD8, out[1]);
	}

	@Test
	void JPEG도_받는다() throws IOException {
		byte[] jpeg = encode(canvas(900, 900, BufferedImage.TYPE_INT_RGB), "jpg");
		BufferedImage img = decode(ProfileImageProcessor.process(jpeg));
		assertEquals(512, img.getWidth());
		assertEquals(512, img.getHeight());
	}

	@Test
	void 투명한_PNG는_흰_바탕에_올린다() throws IOException {
		BufferedImage clear = new BufferedImage(100, 100, BufferedImage.TYPE_INT_ARGB); // 전부 투명
		BufferedImage img = decode(ProfileImageProcessor.process(encode(clear, "png")));
		Color c = new Color(img.getRGB(50, 50));
		assertTrue(c.getRed() > 240 && c.getGreen() > 240 && c.getBlue() > 240, "흰색이어야 함: " + c);
	}

	@Test
	void 확장자나_보낸_쪽_형식과_상관없이_실제_내용으로_판단한다() throws IOException {
		// PNG 바이트는 이름이 뭐든 통과 (이름은 이 부품에 아예 안 들어옴), 아래는 거절되는 쪽
		assertNotNull(ProfileImageProcessor.process(png(50, 50)));
		rejected("이름만 사진.jpg 인 글자 파일입니다".getBytes(StandardCharsets.UTF_8));
	}

	// ===== 거절 =====

	@Test
	void 빈_파일과_5MB를_넘는_파일은_400() {
		assertEquals("사진 파일을 선택해 주세요.", rejected(new byte[0]).getMessage());
		byte[] big = new byte[ProfileImageProcessor.MAX_BYTES + 1];
		new Random(1).nextBytes(big);
		assertEquals("사진은 5MB 이하만 올릴 수 있습니다.", rejected(big).getMessage());
	}

	@Test
	void 이미지가_아닌_파일은_확장자가_뭐든_400() {
		assertEquals("JPG 또는 PNG 사진만 올릴 수 있습니다.", rejected("hello, this is not an image".getBytes(StandardCharsets.UTF_8)).getMessage());
		assertEquals("JPG 또는 PNG 사진만 올릴 수 있습니다.", rejected("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n".getBytes(StandardCharsets.UTF_8)).getMessage());
		byte[] random = new byte[2000];
		new Random(2).nextBytes(random);
		rejected(random);
	}

	@Test
	void GIF_BMP는_이미지여도_허용_목록에_없어_400() throws IOException {
		assertEquals("JPG 또는 PNG 사진만 올릴 수 있습니다.", rejected(encode(canvas(60, 60, BufferedImage.TYPE_INT_RGB), "gif")).getMessage());
		assertEquals("JPG 또는 PNG 사진만 올릴 수 있습니다.", rejected(encode(canvas(60, 60, BufferedImage.TYPE_INT_RGB), "bmp")).getMessage());
	}

	@Test
	void 파일은_작아도_픽셀_수가_한도를_넘으면_펼치기_전에_400() throws IOException {
		// 단색 회색 PNG 는 아주 잘 압축되어 파일은 작지만 펼치면 2,600만 화소
		BufferedImage huge = new BufferedImage(5100, 5100, BufferedImage.TYPE_BYTE_GRAY);
		byte[] bytes = encode(huge, "png");
		assertTrue(bytes.length < ProfileImageProcessor.MAX_BYTES, "파일 자체는 한도 안: " + bytes.length);
		assertTrue(rejected(bytes).getMessage().contains("너무 큽니다"));
	}

	@Test
	void 중간에_잘린_사진은_읽을_수_없다는_400() throws IOException {
		byte[] full = png(300, 300);
		byte[] cut = Arrays.copyOf(full, full.length / 3);
		assertEquals("사진을 읽을 수 없습니다. 다른 파일로 올려 주세요.", rejected(cut).getMessage());
	}

	@Test
	void 같은_입력은_입력을_바꾸지_않는다() throws IOException {
		byte[] in = png(700, 700);
		byte[] copy = in.clone();
		ProfileImageProcessor.process(in);
		assertArrayEquals(copy, in);
	}
}
