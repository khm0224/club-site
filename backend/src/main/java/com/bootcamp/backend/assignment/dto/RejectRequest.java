package com.bootcamp.backend.assignment.dto;

/** 거절 본문 (P3-4 화주의 지원서 거절 · P3-5 기사의 배차 거절). reason 필수 (앞뒤 공백 제거, 500자까지) */
public record RejectRequest(String reason) {
}
