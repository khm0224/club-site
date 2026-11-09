package com.bootcamp.backend.verification.dto;

import com.bootcamp.backend.verification.verifier.CheckItem;
import com.bootcamp.backend.verification.verifier.CheckResult;

/** 응답의 checks[] 한 줄: { item, label, passed, message } */
public record CheckView(CheckItem item, String label, boolean passed, String message) {

	public static CheckView of(CheckResult r) {
		return new CheckView(r.item(), r.item().getLabel(), r.passed(), r.message());
	}

	/** 화면에 보일 이름을 바꿀 때 (회사 인증의 BUSINESS → "사업자") */
	public static CheckView of(CheckResult r, String label) {
		return new CheckView(r.item(), label, r.passed(), r.message());
	}
}
