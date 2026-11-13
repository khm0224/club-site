package com.bootcamp.backend.assignment;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.LocalDateTime;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.assignment.entity.ShipmentAssignment;

/**
 * 10번 #16 수락 대기 배차의 응답 기한 (저장하지 않고 계산):
 * min(배차 + 2시간, 상차 − 1시간), 단 배차 + 30분보다 이르지 않고, 상차 시각보다 늦지 않음
 */
class AcceptDeadlineTest {

	private static final LocalDateTime ASSIGNED = LocalDateTime.of(2030, 11, 10, 10, 0);

	@Test
	void 상차가_멀면_배차_2시간_뒤() {
		assertEquals(LocalDateTime.of(2030, 11, 10, 12, 0),
				ShipmentAssignment.acceptDeadline(ASSIGNED, LocalDateTime.of(2030, 11, 11, 9, 0)));
	}

	@Test
	void 상차가_가까우면_상차_1시간_전() {
		assertEquals(LocalDateTime.of(2030, 11, 10, 11, 30),
				ShipmentAssignment.acceptDeadline(ASSIGNED, LocalDateTime.of(2030, 11, 10, 12, 30)));
	}

	@Test
	void 아주_가까우면_최소_30분() {
		assertEquals(LocalDateTime.of(2030, 11, 10, 10, 30),
				ShipmentAssignment.acceptDeadline(ASSIGNED, LocalDateTime.of(2030, 11, 10, 11, 10)));
	}

	@Test
	void 최소_30분이_상차를_넘으면_상차_시각() {
		assertEquals(LocalDateTime.of(2030, 11, 10, 10, 20),
				ShipmentAssignment.acceptDeadline(ASSIGNED, LocalDateTime.of(2030, 11, 10, 10, 20)));
	}

	@Test
	void 상차_뒤에_배차됐으면_상차_시각() {
		assertEquals(LocalDateTime.of(2030, 11, 10, 9, 50),
				ShipmentAssignment.acceptDeadline(ASSIGNED, LocalDateTime.of(2030, 11, 10, 9, 50)));
	}
}
