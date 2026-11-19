package com.bootcamp.backend.report.dto;

import jakarta.validation.constraints.NotNull;

/** 이의 제기 { text }: 제재 1건에 한 번. 앞뒤 공백을 뺀 10~1,000자는 서비스가 검사 */
public record SanctionAppealRequest(@NotNull(message = "이의 제기 내용을 적어 주세요.") String text) {
}
