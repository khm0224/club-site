package com.bootcamp.backend.verification.service;

import com.bootcamp.backend.verification.dto.DriverVerificationRequest;
import com.bootcamp.backend.verification.dto.VerificationResultResponse;

/** 기사 인증 신청 (로드맵 5단계 · 6-2) */
public interface DriverVerificationService {

	VerificationResultResponse apply(Long userId, DriverVerificationRequest request);
}
