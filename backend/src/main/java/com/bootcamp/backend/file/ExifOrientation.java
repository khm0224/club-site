package com.bootcamp.backend.file;

/**
 * JPEG 의 EXIF 회전 정보(Orientation, 태그 0x0112)만 읽음. 자바 기본 ImageIO 가 이 값을 적용하지 않아서 직접 읽음.
 * 못 찾거나 모양이 이상하면 1(그대로). 파일 앞쪽 64KB 안의 APP1(Exif) 구간만 봄.
 */
final class ExifOrientation {

	private static final int SCAN_LIMIT = 64 * 1024;

	private ExifOrientation() {
	}

	static int read(byte[] b) {
		try {
			if (b.length < 4 || u8(b, 0) != 0xFF || u8(b, 1) != 0xD8) {
				return 1; // JPEG 아님 (PNG 등)
			}
			int i = 2;
			int limit = Math.min(b.length, SCAN_LIMIT);
			while (i + 4 <= limit) {
				if (u8(b, i) != 0xFF) {
					return 1;
				}
				int marker = u8(b, i + 1);
				if (marker == 0xDA || marker == 0xD9) {
					return 1; // 이미지 데이터 시작 / 끝 → 더 없음
				}
				int len = (u8(b, i + 2) << 8) | u8(b, i + 3);
				if (len < 2) {
					return 1;
				}
				if (marker == 0xE1 && i + 10 <= b.length
						&& b[i + 4] == 'E' && b[i + 5] == 'x' && b[i + 6] == 'i' && b[i + 7] == 'f') {
					return fromTiff(b, i + 10, Math.min(b.length, i + 2 + len));
				}
				i += 2 + len;
			}
		} catch (RuntimeException e) {
			// 잘린 파일 등 → 그대로
		}
		return 1;
	}

	/** tiff = TIFF 머리 시작 위치, end = APP1 구간 끝 */
	private static int fromTiff(byte[] b, int tiff, int end) {
		if (tiff + 8 > end) {
			return 1;
		}
		boolean little = b[tiff] == 'I' && b[tiff + 1] == 'I';
		if (!little && !(b[tiff] == 'M' && b[tiff + 1] == 'M')) {
			return 1;
		}
		int ifd = tiff + (int) u32(b, tiff + 4, little);
		if (ifd + 2 > end) {
			return 1;
		}
		int count = u16(b, ifd, little);
		for (int k = 0; k < count; k++) {
			int entry = ifd + 2 + k * 12;
			if (entry + 12 > end) {
				return 1;
			}
			if (u16(b, entry, little) == 0x0112) {
				int value = u16(b, entry + 8, little);
				return value >= 1 && value <= 8 ? value : 1;
			}
		}
		return 1;
	}

	private static int u8(byte[] b, int i) {
		return b[i] & 0xFF;
	}

	private static int u16(byte[] b, int i, boolean little) {
		return little ? (u8(b, i) | (u8(b, i + 1) << 8)) : ((u8(b, i) << 8) | u8(b, i + 1));
	}

	private static long u32(byte[] b, int i, boolean little) {
		return little
				? (u8(b, i) | (u8(b, i + 1) << 8) | (u8(b, i + 2) << 16) | ((long) u8(b, i + 3) << 24))
				: (((long) u8(b, i) << 24) | (u8(b, i + 1) << 16) | (u8(b, i + 2) << 8) | u8(b, i + 3));
	}
}
