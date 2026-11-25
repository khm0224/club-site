package com.bootcamp.backend.file;

import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.geom.AffineTransform;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Iterator;
import java.util.Locale;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReadParam;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.MemoryCacheImageOutputStream;

import org.springframework.stereotype.Component;

import com.bootcamp.backend.common.exception.BusinessException;

/**
 * 프로필 사진 검사 · 줄이기 (3차 A1, 02 SD1, 03 OA8). 자바 기본 기능(ImageIO)만 씀 → 새 라이브러리 없음.
 * 1. 크기 10MB 이하 (서버 업로드 한도와 같음)
 * 2. 확장자 · 보낸 쪽 형식을 믿지 않고, 파일 내용을 이미지로 읽어 JPEG · PNG 인지 확인
 * 3. 펼치기 전에 가로 · 세로 픽셀 수를 먼저 확인 (작은 파일이 펼치면 아주 큰 이미지인 경우 막기)
 * 4. 큰 사진은 처음부터 줄여서 읽음 (서버 메모리 보호)
 * 5. 휴대폰 사진의 회전 정보(EXIF Orientation)대로 바로 세움
 * 6. 긴 변 512px 로 줄여 새로 그린 JPEG 한 장 → 촬영 위치 등 메타 정보 · 숨은 내용이 모두 사라짐. 원본은 버림
 * 7. 시간 한도 (REPORT 24): 처리는 전용 작업 스레드(최대 WORKERS 개)에서 하고 요청은 TIME_LIMIT 만 기다림.
 *    넘으면 400 으로 끝내고, 읽던 쪽은 진행 알림 때마다 마감을 확인해 스스로 멈춤 (스캔이 아주 많은 프로그레시브 JPEG 등)
 */
@Component
public class ProfileImageProcessor {

	/** 사진 하나 처리 시간 한도 */
	public static final java.time.Duration TIME_LIMIT = java.time.Duration.ofSeconds(5);
	static final int WORKERS = 2;
	public static final String TOO_SLOW = "사진을 처리하는 데 시간이 너무 오래 걸립니다. 다른 사진으로 올려 주세요.";
	public static final String BUSY = "사진을 처리하는 요청이 많습니다. 잠시 후 다시 시도해 주세요.";

	private final java.time.Duration timeLimit;
	private final java.util.concurrent.ExecutorService workers;

	public ProfileImageProcessor() {
		this(TIME_LIMIT);
	}

	/** 테스트에서 한도를 줄이려고 */
	ProfileImageProcessor(java.time.Duration timeLimit) {
		this.timeLimit = timeLimit;
		var count = new java.util.concurrent.atomic.AtomicInteger();
		this.workers = new java.util.concurrent.ThreadPoolExecutor(WORKERS, WORKERS, 0L, java.util.concurrent.TimeUnit.MILLISECONDS,
				new java.util.concurrent.ArrayBlockingQueue<>(WORKERS * 4), r -> {
					Thread t = new Thread(r, "image-decode-" + count.incrementAndGet());
					t.setDaemon(true);
					return t;
				});
	}

	public static final int MAX_BYTES = 10 * 1024 * 1024;
	public static final int TARGET_LONG_SIDE = 512;
	/** 한 변 최대 · 전체 픽셀 최대 (펼치기 전에 확인) */
	static final int MAX_SIDE = 20_000;
	static final long MAX_PIXELS = 100_000_000L;
	private static final float JPEG_QUALITY = 0.85f;

	public static final String EMPTY = "사진을 선택해 주세요.";
	public static final String TOO_LARGE = "사진은 10MB 이하로 올려 주세요.";
	public static final String NOT_IMAGE = "JPG 또는 PNG 사진만 올릴 수 있습니다.";
	public static final String TOO_MANY_PIXELS = "사진의 가로 · 세로가 너무 큽니다. 더 작은 사진으로 올려 주세요.";
	public static final String UNREADABLE = "사진을 읽을 수 없습니다. 다른 사진으로 올려 주세요.";

	/** 줄인 결과: 항상 JPEG */
	public record Processed(byte[] bytes, String extension, String contentType, int width, int height) {
	}

	public Processed process(byte[] input) {
		if (input == null || input.length == 0) {
			throw BusinessException.badRequest(EMPTY);
		}
		if (input.length > MAX_BYTES) {
			throw BusinessException.badRequest(TOO_LARGE);
		}
		long deadline = System.nanoTime() + timeLimit.toNanos();
		java.util.concurrent.Future<Processed> job;
		try {
			job = workers.submit(() -> {
				BufferedImage image = readSmall(input, deadline);
				image = applyOrientation(image, ExifOrientation.read(input));
				BufferedImage resized = resize(image);
				return new Processed(writeJpeg(resized), "jpg", "image/jpeg", resized.getWidth(), resized.getHeight());
			});
		} catch (java.util.concurrent.RejectedExecutionException e) {
			throw new BusinessException(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE, BUSY);
		}
		try {
			return job.get(Math.max(0, deadline - System.nanoTime()), java.util.concurrent.TimeUnit.NANOSECONDS);
		} catch (java.util.concurrent.TimeoutException e) {
			job.cancel(true); // 읽는 쪽은 마감 · 중단 표시를 보고 멈춤
			throw BusinessException.badRequest(TOO_SLOW);
		} catch (InterruptedException e) {
			job.cancel(true);
			Thread.currentThread().interrupt();
			throw BusinessException.badRequest(TOO_SLOW);
		} catch (java.util.concurrent.ExecutionException e) {
			if (e.getCause() instanceof BusinessException be) {
				throw be;
			}
			if (e.getCause() instanceof RuntimeException re) {
				throw re;
			}
			throw new IllegalStateException(e.getCause());
		}
	}

	@jakarta.annotation.PreDestroy
	void shutdown() {
		workers.shutdownNow();
	}

	/** 형식 확인 → 픽셀 수 확인 → 줄여 읽기. 마감(nanoTime)이 지나거나 작업이 취소되면 읽기를 멈추고 TOO_SLOW */
	private static BufferedImage readSmall(byte[] input, long deadline) {
		try (ImageInputStream in = ImageIO.createImageInputStream(new ByteArrayInputStream(input))) {
			Iterator<ImageReader> readers = in == null ? null : ImageIO.getImageReaders(in);
			if (readers == null || !readers.hasNext()) {
				throw BusinessException.badRequest(NOT_IMAGE);
			}
			ImageReader reader = readers.next();
			try {
				String format = reader.getFormatName().toLowerCase(Locale.ROOT);
				if (!format.equals("jpeg") && !format.equals("jpg") && !format.equals("png")) {
					throw BusinessException.badRequest(NOT_IMAGE);
				}
				reader.setInput(in, true, true); // 메타 정보는 읽지 않음
				int w = reader.getWidth(0);
				int h = reader.getHeight(0);
				if (w <= 0 || h <= 0 || w > MAX_SIDE || h > MAX_SIDE || (long) w * h > MAX_PIXELS) {
					throw BusinessException.badRequest(TOO_MANY_PIXELS);
				}
				ImageReadParam param = reader.getDefaultReadParam();
				// 긴 변이 목표의 2배를 넘으면 건너뛰며 읽음 (예: 4000px → 4칸마다 1칸 = 1000px). 품질은 아래 줄이기에서 맞춤
				int step = Math.max(1, Math.max(w, h) / (TARGET_LONG_SIDE * 2));
				param.setSourceSubsampling(step, step, 0, 0);
				// 읽는 스레드 안에서 받는 진행 알림마다 마감을 확인 → 넘었으면 같은 스레드에서 abort (JPEG 읽기는 다른 스레드의 abort 를 받지 않음)
				var aborted = new java.util.concurrent.atomic.AtomicBoolean();
				reader.addIIOReadProgressListener(new DeadlineListener(deadline, aborted));
				BufferedImage image = reader.read(0, param);
				if (aborted.get() || System.nanoTime() > deadline || Thread.currentThread().isInterrupted()) {
					throw BusinessException.badRequest(TOO_SLOW);
				}
				if (image == null) {
					throw BusinessException.badRequest(UNREADABLE);
				}
				return image;
			} finally {
				reader.dispose();
			}
		} catch (BusinessException e) {
			throw e;
		} catch (IOException | RuntimeException e) {
			// 깨진 파일, 자바가 못 읽는 JPEG(CMYK 등)
			throw BusinessException.badRequest(UNREADABLE);
		}
	}

	/** 진행 알림을 받을 때마다 마감 · 취소를 확인해 읽기를 멈춤 */
	private record DeadlineListener(long deadline, java.util.concurrent.atomic.AtomicBoolean aborted)
			implements javax.imageio.event.IIOReadProgressListener {

		private void check(ImageReader source) {
			if (!aborted.get() && (System.nanoTime() > deadline || Thread.currentThread().isInterrupted())) {
				aborted.set(true);
				source.abort();
			}
		}

		@Override public void sequenceStarted(ImageReader source, int minIndex) { check(source); }
		@Override public void sequenceComplete(ImageReader source) { }
		@Override public void imageStarted(ImageReader source, int imageIndex) { check(source); }
		@Override public void imageProgress(ImageReader source, float percentageDone) { check(source); }
		@Override public void imageComplete(ImageReader source) { }
		@Override public void thumbnailStarted(ImageReader source, int imageIndex, int thumbnailIndex) { check(source); }
		@Override public void thumbnailProgress(ImageReader source, float percentageDone) { check(source); }
		@Override public void thumbnailComplete(ImageReader source) { }
		@Override public void readAborted(ImageReader source) { aborted.set(true); }
	}

	/** 긴 변 512px (작은 사진은 키우지 않음). 투명 PNG 는 흰 바탕에 그림 */
	private static BufferedImage resize(BufferedImage src) {
		int w = src.getWidth();
		int h = src.getHeight();
		double scale = Math.min(1.0, (double) TARGET_LONG_SIDE / Math.max(w, h));
		int tw = Math.max(1, (int) Math.round(w * scale));
		int th = Math.max(1, (int) Math.round(h * scale));
		BufferedImage out = new BufferedImage(tw, th, BufferedImage.TYPE_INT_RGB);
		Graphics2D g = out.createGraphics();
		try {
			g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
			g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
			g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
			g.setColor(java.awt.Color.WHITE);
			g.fillRect(0, 0, tw, th);
			g.drawImage(src, 0, 0, tw, th, null);
		} finally {
			g.dispose();
		}
		return out;
	}

	private static byte[] writeJpeg(BufferedImage image) {
		ImageWriter writer = ImageIO.getImageWritersByFormatName("jpeg").next();
		ByteArrayOutputStream bytes = new ByteArrayOutputStream();
		try (MemoryCacheImageOutputStream out = new MemoryCacheImageOutputStream(bytes)) {
			writer.setOutput(out);
			ImageWriteParam param = writer.getDefaultWriteParam();
			param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
			param.setCompressionQuality(JPEG_QUALITY);
			writer.write(null, new IIOImage(image, null, null), param); // 메타 정보 없이 씀
		} catch (IOException e) {
			throw new IllegalStateException("사진을 저장 형식으로 바꾸지 못했습니다.", e);
		} finally {
			writer.dispose();
		}
		return bytes.toByteArray();
	}

	/** EXIF Orientation 1~8 대로 회전 · 뒤집기 (1 = 그대로) */
	static BufferedImage applyOrientation(BufferedImage src, int orientation) {
		if (orientation < 2 || orientation > 8) {
			return src;
		}
		int w = src.getWidth();
		int h = src.getHeight();
		boolean swap = orientation >= 5;
		AffineTransform t = new AffineTransform();
		switch (orientation) {
			case 2 -> { t.translate(w, 0); t.scale(-1, 1); }
			case 3 -> { t.translate(w, h); t.rotate(Math.PI); }
			case 4 -> { t.translate(0, h); t.scale(1, -1); }
			case 5 -> { t.rotate(-Math.PI / 2); t.scale(-1, 1); }
			case 6 -> { t.translate(h, 0); t.rotate(Math.PI / 2); }
			case 7 -> { t.scale(-1, 1); t.translate(-h, 0); t.translate(0, w); t.rotate(3 * Math.PI / 2); }
			case 8 -> { t.translate(0, w); t.rotate(3 * Math.PI / 2); }
			default -> { }
		}
		BufferedImage out = new BufferedImage(swap ? h : w, swap ? w : h, BufferedImage.TYPE_INT_RGB);
		Graphics2D g = out.createGraphics();
		try {
			g.setColor(java.awt.Color.WHITE);
			g.fillRect(0, 0, out.getWidth(), out.getHeight());
			g.drawImage(src, t, null);
		} finally {
			g.dispose();
		}
		return out;
	}
}
