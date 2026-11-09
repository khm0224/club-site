package com.bootcamp.backend.verification.verifier;

import java.util.Optional;

/** 휴대폰 본인인증 (실제: 통신사 · PASS). 인증번호 발급 · 확인은 서비스에서, 여기서는 명의자 실명만 */
public interface IdentityVerifier {

	/** 휴대폰 명의자 실명. 등록되지 않은 번호면 empty */
	Optional<String> findName(String phone);
}
