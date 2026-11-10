package com.bootcamp.backend.verification.dto;

/**
 * 인증번호 발급 결과. 시연용이라 문자 대신 demoCode 를 응답에 담아 화면에 표시.
 * resendAfterSeconds = 다시 요청할 수 있을 때까지 기다릴 초 (S2, 화면의 "다시 받기" 버튼 대기)
 */
public record PhoneCodeResponse(int expiresInSeconds, int resendAfterSeconds, String demoCode) {
}
