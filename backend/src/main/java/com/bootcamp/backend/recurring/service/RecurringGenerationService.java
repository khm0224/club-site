package com.bootcamp.backend.recurring.service;

import java.time.LocalDate;
import java.util.List;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;

import com.bootcamp.backend.recurring.repository.RecurringShipmentRepository;
import com.bootcamp.backend.recurring.repository.RecurringShipmentRunRepository;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * P5-2 정기 배송 자동 생성. 이 클래스 자체는 트랜잭션이 없고, 규칙 하나는 RecurringRunCreator 가 따로 한 트랜잭션으로 처리
 * (한 규칙이 실패해도 나머지는 계속). 같은 날짜를 두 번 돌려도 규칙 · 날짜당 회차 1행(ux_recurring_run_date)이라 중복 생성이 없고,
 * 동시에 돌아 부딪히면 중복 오류를 조용히 건너뜀.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class RecurringGenerationService {

	/** 오늘 기준으로 미리 만들어 두는 날수: 내일 · 모레 · 3일 뒤 */
	public static final int LEAD_DAYS = 3;

	private final RecurringShipmentRepository recurringRepository;
	private final RecurringShipmentRunRepository runRepository;
	private final RecurringRunCreator runCreator;

	/** created = 새로 만든 회차, skipped = 만들지 않음(이미 있음 · 쉬는 날 · 요일 아님 …), failed = 오류 */
	public record Result(int created, int skipped, int failed) {

		Result plus(Result o) {
			return new Result(created + o.created, skipped + o.skipped, failed + o.failed);
		}
	}

	/** 이 날짜의 회차를 만들 수 있는 모든 규칙에 대해 */
	public Result generate(LocalDate serviceDate) {
		List<Long> ids = recurringRepository.findGeneratableIds(serviceDate);
		int created = 0;
		int skipped = 0;
		int failed = 0;
		for (Long id : ids) {
			try {
				if (runCreator.create(id, serviceDate)) {
					created++;
				} else {
					skipped++;
				}
			} catch (DataIntegrityViolationException e) {
				if (runRepository.existsByRecurring_RecurringIdAndServiceDate(id, serviceDate)) {
					skipped++; // 동시에 돌아 같은 (규칙, 날짜)를 다른 쪽이 먼저 만든 경우: 조용히 건너뜀
					log.debug("정기 배송 {} {} 회차는 이미 만들어져 있음", id, serviceDate);
				} else {
					failed++; // 그 밖의 제약 위반은 진짜 오류라 숨기지 않음
					log.error("정기 배송 {} {} 회차 생성 실패 (DB 제약)", id, serviceDate, e);
				}
			} catch (RuntimeException e) {
				failed++;
				log.error("정기 배송 {} {} 회차 생성 실패", id, serviceDate, e);
			}
		}
		log.info("정기 배송 {} 생성: 새로 {} · 건너뜀 {} · 실패 {}", serviceDate, created, skipped, failed);
		return new Result(created, skipped, failed);
	}

	/**
	 * 오늘부터 앞으로 LEAD_DAYS 일(내일 ~ 3일 뒤)을 모두 확인해 빠진 회차를 채움.
	 * 3일 뒤만 만들면 서버가 꺼져 있던 날 · 방금 만든 규칙의 처음 이틀이 영영 비므로 내일 · 모레도 함께 봄 (이미 있으면 건너뜀)
	 */
	public Result generateUpcoming(LocalDate today) {
		Result total = new Result(0, 0, 0);
		for (int i = 1; i <= LEAD_DAYS; i++) {
			total = total.plus(generate(today.plusDays(i)));
		}
		return total;
	}
}
