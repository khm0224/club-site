package com.bootcamp.backend.common.util;

/**
 * 사업자등록번호는 DB · registry 모두 숫자 10자리로 다룹니다.
 * 화면 입력은 "220-81-62517" 처럼 하이픈이 있어도 되지만, 저장 · 조회 전에 반드시 normalize 합니다.
 * (형식이 섞이면 같은 회사가 두 행이 되어 companies.business_number UNIQUE 가 못 막음)
 */
public final class BusinessNumbers {

	private BusinessNumbers() {
	}

	/** 숫자만 남김. null 이면 null */
	public static String normalize(String businessNumber) {
		return businessNumber == null ? null : businessNumber.replaceAll("[^0-9]", "");
	}
}
