package com.bootcamp.backend.verification.dto;

/** 인증번호 발급 결과. 시연용이라 문자 대신 demoCode 를 응답에 담아 화면에 표시 */
public record PhoneCodeResponse(int expiresInSeconds, String demoCode) {
}
