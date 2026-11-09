package com.bootcamp.backend.verification.entity;

public enum ApplicationStatus {
	DRAFT, // 임시저장 (C)
	PENDING, // 심사 중 (C)
	APPROVED, // 승인
	REJECTED, // 거절
	WITHDRAWN // 철회 (C)
}
