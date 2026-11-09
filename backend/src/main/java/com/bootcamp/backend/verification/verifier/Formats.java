package com.bootcamp.backend.verification.verifier;

import java.util.regex.Pattern;

/** 번호 형식 검사. 사업자번호 검증번호는 common.util.BusinessNumbers.isValid */
public final class Formats {

	/** 운전면허: 11-22-123456-01 */
	private static final Pattern LICENSE = Pattern.compile("^\\d{2}-\\d{2}-\\d{6}-\\d{2}$");

	/** 화물운송 종사자격: 2024-001234 */
	private static final Pattern FREIGHT_CERT = Pattern.compile("^\\d{4}-\\d{6}$");

	/** 차량번호: 12가3456 / 123가4567 / 경기12바3456 (공백 제거 후) */
	private static final Pattern PLATE = Pattern.compile("^([가-힣]{2})?\\d{2,3}[가-힣]\\d{4}$");

	private Formats() {
	}

	public static boolean isLicenseNumber(String s) {
		return s != null && LICENSE.matcher(s.trim()).matches();
	}

	public static boolean isFreightCertNumber(String s) {
		return s != null && FREIGHT_CERT.matcher(s.trim()).matches();
	}

	public static boolean isPlateNumber(String s) {
		return s != null && PLATE.matcher(normalizePlate(s)).matches();
	}

	/** 차량번호는 공백 없이 저장 · 조회 */
	public static String normalizePlate(String plate) {
		return plate == null ? null : plate.replaceAll("\\s", "");
	}
}
