package com.bootcamp.backend.common.entity;

/** 플랫폼 인증 상태 - drivers · companies · vehicles 공통 */
public enum VerificationStatus {
	NOT_APPROVED, // 미승인 (기본)
	APPROVED, // 승인
	SUSPENDED // 정지 (A 에서는 안 씀)
}
