package com.bootcamp.backend.verification.service;

import com.bootcamp.backend.verification.dto.MyVerificationResponse;

/** 내 인증 상태 조회 (로드맵 6-4) */
public interface MyVerificationService {

	MyVerificationResponse getMine(Long userId);
}
