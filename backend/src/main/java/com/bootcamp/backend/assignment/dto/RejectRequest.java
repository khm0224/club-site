package com.bootcamp.backend.assignment.dto;

/** P3-4 거절 본문. reason 필수 (앞뒤 공백 제거, 500자까지) */
public record RejectRequest(String reason) {
}
