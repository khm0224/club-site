package com.bootcamp.backend.user.entity;

/** B 에서 company_member_roles 테이블로 옮김 */
public enum MemberRole {
	OWNER, // 대표 (가입자 본인)
	MANAGER, // 담당자
	DRIVER // 기사 (기사 인증으로 생긴 소속)
}
