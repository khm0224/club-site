package com.bootcamp.backend.user.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** 차단하기 (P6-4). reason 은 선택 */
public record BlockRequest(
		@NotNull(message = "차단할 회원을 선택해 주세요.") Long userId,
		@Size(max = 500, message = "차단 사유는 500자까지 쓸 수 있습니다.") String reason) {
}
