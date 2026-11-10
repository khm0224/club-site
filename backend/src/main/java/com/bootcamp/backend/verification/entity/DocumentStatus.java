package com.bootcamp.backend.verification.entity;

/** 서류 심사 상태 (chk_verification_documents_status) */
public enum DocumentStatus {
	PENDING, // 심사 대기
	APPROVED, // 승인
	REJECTED // 거절
}
