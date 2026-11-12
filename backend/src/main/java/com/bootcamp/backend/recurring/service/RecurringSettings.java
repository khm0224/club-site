package com.bootcamp.backend.recurring.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * 정기 배송 실행 중에 바뀔 수 있는 설정.
 * generateOnChange = 규칙을 만들거나 고치거나 다시 시작한 직후 그 규칙의 요청을 바로 만들지
 * (app.recurring.generate-on-change, 기본 켬). 테스트가 켜고 끌 수 있게 값을 바꿀 수 있는 객체로 둠
 */
@Component
public class RecurringSettings {

	private volatile boolean generateOnChange;

	public RecurringSettings(@Value("${app.recurring.generate-on-change:true}") boolean generateOnChange) {
		this.generateOnChange = generateOnChange;
	}

	public boolean isGenerateOnChange() {
		return generateOnChange;
	}

	public void setGenerateOnChange(boolean generateOnChange) {
		this.generateOnChange = generateOnChange;
	}
}
