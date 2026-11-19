package com.bootcamp.backend.file;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Iterator;
import java.util.Locale;
import java.util.Set;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.MemoryCacheImageOutputStream;

import com.bootcamp.backend.common.exception.BusinessException;

/**
 * 프로필 사진 검사 + 줄이기 (3차 A1, 02_보안 SD1 ② ③ ⑥). 받은 파일을 **믿지 않고** 서버가 이미지로 읽어 새로 그려 저장:
 * - 크기: 5MB 이하. 가로 × 세로 픽셀 수도 제한 (파일은 작아도 펼치면 아주 큰 이미지가 있음 → 읽기 전에 크기부터 확인)
 * - 종류: 서버가 읽어 본 실제 형식이 JPEG · PNG 일 때만 (허용 목록). 확장자 · 보낸 쪽이 적은 형식은 보지 않음
 * - 새로 그리기: 긴 변 512px 로 줄인 한 장을 JPEG 로 다시 만듦. 원본 바이트는 버림 → 촬영 위치(EXIF) 등 파일에 묻은 정보와
 *   파일 안에 숨긴 다른 내용이 모두 사라짐. 투명한 PNG 는 흰 바탕에 올림
 * 알려진 한계: 스마트폰 사진의 "회전 정보(EXIF)"는 읽지 않으므로 옆으로 누운 사진은 누운 채로 저장됨.
 */
public final class ProfileImageProcessor {

	/** 올릴 수 있는 파일 크기 */
	public static final int MAX_BYTES = 5 * 1024 * 1024;
	/** 가로 × 세로 한도 (제안값, 2,500만 화소 ≈ 5000×5000) */
	static final long MAX_PIXELS = 25_000_000L;
	/** 저장하는 긴 변 */
	static final int MAX_SIDE = 512;
	private static final float JPEG_QUALITY = 0.85f;
	private static final Set<String> ALLOWED_FORMATS = Set.of("jpeg", "jpg", "png");

	private ProfileImageProcessor() {
	}

	/** 통과하면 줄여서 다시 만든 JPEG 바이트. 아니면 한글 문구의 400 */
	public static byte[] process(byte[] input) {
		if (input == null || input.length == 0) {
			throw BusinessException.badRequest("사진 파일을 선택해 주세요.");
		}
		if (input.length > MAX_BYTES) {
			throw BusinessException.badRequest("사진은 5MB 이하만 올릴 수 있습니다.");
		}
		BufferedImage source = read(input);
		BufferedImage resized = resizeOnWhite(source);
		return writeJpeg(resized);
	}

	/** 실제 형식 확인 → 크기(픽셀) 확인 → 그때서야 펼침 */
	private static BufferedImage read(byte[] input) {
		try (ImageInputStream in = ImageIO.createImageInputStream(new ByteArrayInputStream(input))) {
			Iterator<ImageReader> readers = in == null ? null : ImageIO.getImageReaders(in);
			if (readers == null || !readers.hasNext()) {
				throw notAllowed();
			}
			ImageReader reader = readers.next();
			try {
				String format = reader.getFormatName().toLowerCase(Locale.ROOT);
				if (!ALLOWED_FORMATS.contains(format)) {
					throw notAllowed();
				}
				reader.setInput(in, true, true);
				int width = reader.getWidth(0);
				int height = reader.getHeight(0);
				if (width <= 0 || height <= 0 || (long) width * height > MAX_PIXELS) {
					throw BusinessException.badRequest("사진이 너무 큽니다. 가로 × 세로가 2,500만 화소(약 5000 × 5000) 이하인 사진을 올려 주세요.");
				}
				BufferedImage image = reader.read(0);
				if (image == null) {
					throw unreadable();
				}
				return image;
			} finally {
				reader.dispose();
			}
		} catch (IOException | RuntimeException e) {
			if (e instanceof BusinessException be) {
				throw be;
			}
			throw unreadable();
		}
	}

	/** 긴 변을 MAX_SIDE 로 (이미 작으면 그대로) 흰 바탕 RGB 에 다시 그림 */
	private static BufferedImage resizeOnWhite(BufferedImage source) {
		int w = source.getWidth();
		int h = source.getHeight();
		double scale = Math.min(1.0, (double) MAX_SIDE / Math.max(w, h));
		int tw = Math.max(1, (int) Math.round(w * scale));
		int th = Math.max(1, (int) Math.round(h * scale));
		BufferedImage out = new BufferedImage(tw, th, BufferedImage.TYPE_INT_RGB);
		Graphics2D g = out.createGraphics();
		try {
			g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
			g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
			g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
			g.setColor(Color.WHITE);
			g.fillRect(0, 0, tw, th);
			// 큰 사진은 한 번에 줄이면 거칠어서, 절반씩 줄여 가며 목표 크기에 가깝게
			BufferedImage current = source;
			int cw = w;
			int ch = h;
			while (cw / 2 >= tw && ch / 2 >= th) {
				cw /= 2;
				ch /= 2;
				BufferedImage half = new BufferedImage(cw, ch, BufferedImage.TYPE_INT_ARGB);
				Graphics2D hg = half.createGraphics();
				hg.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
				hg.drawImage(current, 0, 0, cw, ch, null);
				hg.dispose();
				current = half;
			}
			g.drawImage(current, 0, 0, tw, th, null);
		} finally {
			g.dispose();
		}
		return out;
	}

	private static byte[] writeJpeg(BufferedImage image) {
		ImageWriter writer = ImageIO.getImageWritersByFormatName("jpeg").next();
		try (ByteArrayOutputStream bytes = new ByteArrayOutputStream();
				MemoryCacheImageOutputStream out = new MemoryCacheImageOutputStream(bytes)) {
			ImageWriteParam param = writer.getDefaultWriteParam();
			param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
			param.setCompressionQuality(JPEG_QUALITY);
			writer.setOutput(out);
			writer.write(null, new IIOImage(image, null, null), param); // 메타데이터를 넘기지 않음 → EXIF 등이 안 들어감
			out.flush();
			return bytes.toByteArray();
		} catch (IOException e) {
			throw BusinessException.badRequest("사진을 처리하지 못했습니다. 다른 파일로 올려 주세요.");
		} finally {
			writer.dispose();
		}
	}

	private static BusinessException notAllowed() {
		return BusinessException.badRequest("JPG 또는 PNG 사진만 올릴 수 있습니다.");
	}

	private static BusinessException unreadable() {
		return BusinessException.badRequest("사진을 읽을 수 없습니다. 다른 파일로 올려 주세요.");
	}
}
