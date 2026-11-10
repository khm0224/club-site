package com.bootcamp.backend.common.policy;

/**
 * 동의 · 확인 문구의 버전 값 (2차_내용 10번 #13 제안값).
 * 문구를 바꾸면 버전을 올리고, 약관 · 개인정보 원문은 resources/policies/{terms|privacy}/{버전}.md 로 새 파일을 추가합니다 (옛 파일은 남김, PolicyService).
 * DB 에는 사용자가 동의 · 확인한 당시의 버전이 저장됩니다 (users.terms_version 등).
 */
public final class PolicyVersions {

	/** 이용약관 (users.terms_version) */
	public static final String TERMS = "2026-11-06";

	/** 개인정보 수집 · 이용 (users.privacy_version) */
	public static final String PRIVACY = "2026-11-06";

	/** 1-5 "취급 불가 화물 아님" 확인 문구 (shipments · recurring_shipments.excluded_cargo_notice_version) */
	public static final String EXCLUDED_CARGO = "2026-11-06";

	private PolicyVersions() {
	}
}
