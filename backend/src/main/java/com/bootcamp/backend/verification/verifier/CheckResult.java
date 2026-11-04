package com.bootcamp.backend.verification.verifier;

/** 검증 항목 하나의 결과 (통과 / 실패 + 사유) */
public record CheckResult(CheckItem item, boolean passed, String message) {

	public static CheckResult pass(CheckItem item, String message) {
		return new CheckResult(item, true, message);
	}

	public static CheckResult fail(CheckItem item, String message) {
		return new CheckResult(item, false, message);
	}

	/** 거절 사유 표기 (driver_applications.rejection_reason): "운전면허: 정지된 면허입니다." */
	public String reason() {
		return item.getLabel() + ": " + message;
	}
}
