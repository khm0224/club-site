package com.bootcamp.backend.user.entity;

/**
 * 화면 역할 - DB 칸이 아님 (ver18 에서 users.user_type 삭제).
 * users 의 역할 플래그(is_platform_admin · is_driver · is_requester)로 계산합니다 (User#getUserType).
 * JWT · SecurityConfig(ROLE_xxx) · 프론트 메뉴가 이 값을 씁니다. 최종 모양은 P1 C4 에서 확정.
 */
public enum UserType {
	COMPANY, // 화주 (회사 담당자 · 개인 화주)
	DRIVER, // 기사
	ADMIN; // 플랫폼 관리자

	/** 역할 플래그 → 화면 역할. 관리자 > 기사 > 화주 (User#getUserType · JwtAuthFilter 가 같이 씀) */
	public static UserType of(boolean platformAdmin, boolean driver) {
		if (platformAdmin) {
			return ADMIN;
		}
		return driver ? DRIVER : COMPANY;
	}
}
