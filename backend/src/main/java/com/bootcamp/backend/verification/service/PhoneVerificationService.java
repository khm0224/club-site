package com.bootcamp.backend.verification.service;

import com.bootcamp.backend.verification.dto.PhoneCodeResponse;
import com.bootcamp.backend.verification.dto.PhoneConfirmResponse;

/** 가상 휴대폰 본인인증 (로드맵 4단계 · 6-1) */
public interface PhoneVerificationService {

	/** 인증번호 발급. registry 에 없는 번호면 404 */
	PhoneCodeResponse requestCode(Long userId, String phone);

	/** 인증번호 확인 + 명의자 실명 = 가입 이름 → users.phone 갱신 + phone_verified_at 기록 */
	PhoneConfirmResponse confirm(Long userId, String phone, String code);
}
