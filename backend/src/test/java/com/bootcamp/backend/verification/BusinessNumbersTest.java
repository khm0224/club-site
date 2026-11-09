package com.bootcamp.backend.verification;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.common.util.BusinessNumbers;

class BusinessNumbersTest {

	@Test
	void 하이픈이_있어도_숫자_10자리로_맞춘다() {
		assertEquals("2208162517", BusinessNumbers.normalize("220-81-62517"));
		assertEquals("2208162517", BusinessNumbers.normalize("2208162517"));
	}

	@Test
	void 검증번호가_맞으면_통과한다() {
		assertTrue(BusinessNumbers.isValid("2208162517"));
		assertTrue(BusinessNumbers.isValid("220-81-62517"));
		assertTrue(BusinessNumbers.isValid("1234567891"));
	}

	@Test
	void 마지막_자리가_틀리거나_자릿수가_다르면_실패한다() {
		assertFalse(BusinessNumbers.isValid("2208162518"));
		assertFalse(BusinessNumbers.isValid("4567890123"));
		assertFalse(BusinessNumbers.isValid("220816251"));
		assertFalse(BusinessNumbers.isValid(null));
	}
}
