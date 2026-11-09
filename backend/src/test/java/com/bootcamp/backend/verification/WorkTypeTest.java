package com.bootcamp.backend.verification;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.user.entity.AffiliationType;
import com.bootcamp.backend.verification.entity.RequestedType;
import com.bootcamp.backend.verification.rule.WorkType;

/** 로드맵 3-1 표 · 3-4 표 · 5단계 3번 */
class WorkTypeTest {

	@Test
	void 네_가지_방식이_ver08_조합으로_바뀐다() {
		assertEquals(WorkType.DIRECT, WorkType.resolve(RequestedType.COMPANY, AffiliationType.DIRECT));
		assertEquals(WorkType.JIIP, WorkType.resolve(RequestedType.HYBRID, AffiliationType.JIIP));
		assertEquals(WorkType.INDIVIDUAL, WorkType.resolve(RequestedType.INDIVIDUAL, null));
		assertEquals(WorkType.MIXED, WorkType.resolve(RequestedType.HYBRID, AffiliationType.DIRECT));
	}

	@Test
	void 방식별_필요한_항목() {
		assertFalse(WorkType.DIRECT.needsBusiness());
		assertTrue(WorkType.DIRECT.needsCarrier());
		assertTrue(WorkType.JIIP.needsBusiness());
		assertTrue(WorkType.JIIP.needsCarrier());
		assertTrue(WorkType.INDIVIDUAL.needsBusiness());
		assertFalse(WorkType.INDIVIDUAL.needsCarrier());
		assertTrue(WorkType.MIXED.needsBusiness());
		assertTrue(WorkType.MIXED.needsCarrier());
	}

	@Test
	void 잘못된_조합은_400_사유로_막는다() {
		assertMessage("개인 방식은 소속 관계를 선택하지 않습니다.", RequestedType.INDIVIDUAL, AffiliationType.DIRECT);
		assertMessage("소속 관계(직영 / 지입)를 선택해 주세요.", RequestedType.COMPANY, null);
		assertMessage("소속 관계(직영 / 지입)를 선택해 주세요.", RequestedType.HYBRID, null);
		assertMessage("지입 기사는 본인 사업자번호가 필요합니다.", RequestedType.COMPANY, AffiliationType.JIIP);
		assertMessage("일하는 방식을 선택해 주세요.", null, null);
	}

	private static void assertMessage(String message, RequestedType type, AffiliationType affiliation) {
		BusinessException e = assertThrows(BusinessException.class, () -> WorkType.resolve(type, affiliation));
		assertEquals(message, e.getMessage());
	}
}
