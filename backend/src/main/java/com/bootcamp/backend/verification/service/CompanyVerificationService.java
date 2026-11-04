package com.bootcamp.backend.verification.service;

import com.bootcamp.backend.verification.dto.CompanyVerificationRequest;
import com.bootcamp.backend.verification.dto.VerificationResultResponse;

/** 회사 화주 사업자 인증 (로드맵 6단계 · 6-3) */
public interface CompanyVerificationService {

	VerificationResultResponse verify(Long userId, CompanyVerificationRequest request);
}
