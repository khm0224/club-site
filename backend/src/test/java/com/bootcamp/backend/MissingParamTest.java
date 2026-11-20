package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.support.Ver18SpringTest;

/** 꼭 필요한 주소 값(?email=)이 빠지면 일반 오류(500)가 아니라 400 + 어느 값인지 알려 줌 */
class MissingParamTest extends Ver18SpringTest {

	@Test
	void 필수_주소_값이_빠지면_400이고_어느_값인지_알려_준다() throws Exception {
		Res r = get("/api/auth/check-email", null);
		assertEquals(400, r.status(), r.body());
		assertTrue(r.body().contains("'email' 값이 필요합니다."), r.body());
	}

	@Test
	void 값을_주면_그대로_동작한다() throws Exception {
		Res r = get("/api/auth/check-email?email=hwaju@test.com", null);
		assertEquals(200, r.status(), r.body());
		assertEquals("true", field(r.body(), "exists"));
	}
}
