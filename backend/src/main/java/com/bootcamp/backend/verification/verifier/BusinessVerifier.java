package com.bootcamp.backend.verification.verifier;

import java.time.LocalDate;
import java.util.Optional;

import com.bootcamp.backend.verification.registry.RegistryData.Business;

/** 사업자 (실제: 국세청 상태조회 · 진위확인 - 공공데이터포털 API 로 교체 가능, 10단계) */
public interface BusinessVerifier {

	/** 등록 정보 (승인 시 companies 행을 만들 때 name · owner · openDate 복사) */
	Optional<Business> find(String businessNumber);

	/** 기사 본인 사업자: 정상 영업 + 대표자 = 본인 실명 (5단계 5번. "다른 계정이 쓰는 번호" 는 DB 를 봐야 해서 서비스에서) */
	CheckResult verifyOwner(String businessNumber, String realName);

	/** 회사 화주 사업자 인증: 정상 영업 + 대표자명 일치 + 개업일자 일치 (6단계 7번. 신청자 = 대표자일 필요 없음) */
	CheckResult verifyAuthenticity(String businessNumber, String representativeName, LocalDate openDate);
}
