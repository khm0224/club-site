package com.bootcamp.backend.verification.dto;

/** 본인인증 완료 결과 */
public record PhoneConfirmResponse(boolean phoneVerified, String verifiedName) {
}
