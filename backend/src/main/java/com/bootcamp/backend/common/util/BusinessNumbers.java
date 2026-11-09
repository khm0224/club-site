package com.bootcamp.backend.common.util;

/**
 * 사업자등록번호는 DB · registry 모두 숫자 10자리로 다룹니다.
 * 화면 입력은 "220-81-62517" 처럼 하이픈이 있어도 되지만, 저장 · 조회 전에 반드시 normalize 합니다.
 * (형식이 섞이면 같은 회사가 두 행이 되어 companies.business_number UNIQUE 가 못 막음)
 */
public final class BusinessNumbers {

	/** 국세청 검증번호 가중치 (앞 9자리) */
	private static final int[] WEIGHTS = { 1, 3, 7, 1, 3, 7, 1, 3, 5 };

	private BusinessNumbers() {
	}

	/** 숫자만 남김. null 이면 null */
	public static String normalize(String businessNumber) {
		return businessNumber == null ? null : businessNumber.replaceAll("[^0-9]", "");
	}

	/**
	 * 10자리 + 마지막 자리 검증번호가 맞는지 (하이픈 있어도 됨).
	 * 앞 9자리 × 가중치 합 + (9번째 자리 × 5 의 십의 자리) → 10 에서 뺀 일의 자리 = 마지막 자리
	 */
	public static boolean isValid(String businessNumber) {
		String n = normalize(businessNumber);
		if (n == null || n.length() != 10) {
			return false;
		}
		int sum = 0;
		for (int i = 0; i < 9; i++) {
			sum += (n.charAt(i) - '0') * WEIGHTS[i];
		}
		sum += ((n.charAt(8) - '0') * 5) / 10;
		int check = (10 - sum % 10) % 10;
		return check == n.charAt(9) - '0';
	}

	/**
	 * 사업자번호 가운데 2자리(구분코드)로 법인 여부 추정: 81 · 82 · 83 · 84 · 85 · 86 · 87 · 88 = 법인, 그 외 = 개인.
	 * registry 에 없는 번호로 회사 가입할 때만 씀 (회사 인증을 통과하면 registry 값으로 맞춤).
	 */
	public static boolean looksLikeCorporation(String businessNumber) {
		String n = normalize(businessNumber);
		if (n == null || n.length() != 10) {
			return false;
		}
		int code = Integer.parseInt(n.substring(3, 5));
		return code >= 81 && code <= 88;
	}
}
