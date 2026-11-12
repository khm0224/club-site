package com.bootcamp.backend.recurring.service;

import java.time.LocalDate;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;

import com.bootcamp.backend.recurring.repository.RecurringShipmentRepository;
import com.bootcamp.backend.recurring.repository.RecurringShipmentRunRepository;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;


/**
 * P5-2 정기 배송 자동 생성. 이 클래스 자체는 트랜잭션이 없고, 규칙 하나 · 날짜 하나는 RecurringRunCreator 가 따로 한 트랜잭션으로 처리
 * (한 규칙이 실패해도 나머지는 계속). 같은 날짜를 두 번 돌려도 규칙 · 날짜당 회차 1행(ux_recurring_run_date)이라 중복 생성이 없고,
 * 동시에 돌아 부딪히면 중복 오류를 조용히 건너뜀.
 * 부르는 곳: 새벽 스케줄러(전체 규칙) · 규칙을 만들거나 고치거나 다시 시작한 직후(그 규칙만) · 관리자 실행 API
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class RecurringGenerationService {

	/** 오늘 기준으로 미리 만들어 두는 날수: 오늘 · 내일 · 모레 · 3일 뒤 (오늘은 상차까지 1시간이 넘게 남을 때만 만들어짐) */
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
		Result total = new Result(0, 0, 0);
		for (Long id : recurringRepository.findGeneratableIds(serviceDate)) {
			total = total.plus(createOne(id, serviceDate));
		}
		log.info("정기 배송 {} 생성: 새로 {} · 건너뜀 {} · 실패 {}", serviceDate, total.created(), total.skipped(), total.failed());
		return total;
	}

	/**
	 * 오늘부터 앞으로 LEAD_DAYS 일(오늘 ~ 3일 뒤)을 모두 확인해 빠진 회차를 채움.
	 * 3일 뒤만 만들면 서버가 꺼져 있던 날 · 방금 만든 규칙의 처음 며칠이 비므로 가까운 날도 함께 봄 (이미 있으면 건너뜀).
	 * 새벽(03:10)에 돌 때 "오늘"을 빼면, 전날 낮에 만든 규칙의 첫 운행일이 영영 만들어지지 않으므로 오늘도 포함
	 */
	public Result generateUpcoming(LocalDate today) {
		Result total = new Result(0, 0, 0);
		for (int i = 0; i <= LEAD_DAYS; i++) {
			total = total.plus(generate(today.plusDays(i)));
		}
		return total;
	}

	/**
	 * 규칙 하나만 오늘 ~ 3일 뒤를 바로 만듦 (규칙을 만들거나 고치거나 다시 시작한 직후).
	 * 실패해도 예외를 던지지 않고 건수로만 알림 → 규칙 저장 자체는 성공으로 남음 (새벽 생성이 다시 채움)
	 */
	public Result generateForRule(Long recurringId, LocalDate today) {
		Result total = new Result(0, 0, 0);
		for (int i = 0; i <= LEAD_DAYS; i++) {
			total = total.plus(createOne(recurringId, today.plusDays(i)));
		}
		log.info("정기 배송 {} 즉시 생성: 새로 {} · 건너뜀 {} · 실패 {}", recurringId, total.created(), total.skipped(), total.failed());
		return total;
	}

	/** 규칙 하나 · 날짜 하나. 오류는 건수로만 돌려줌 */
	private Result createOne(Long recurringId, LocalDate serviceDate) {
		try {
			return runCreator.create(recurringId, serviceDate) ? new Result(1, 0, 0) : new Result(0, 1, 0);
		} catch (DataIntegrityViolationException e) {
			if (runRepository.existsByRecurring_RecurringIdAndServiceDate(recurringId, serviceDate)) {
				log.debug("정기 배송 {} {} 회차는 이미 만들어져 있음", recurringId, serviceDate);
				return new Result(0, 1, 0); // 동시에 돌아 같은 (규칙, 날짜)를 다른 쪽이 먼저 만든 경우: 조용히 건너뜀
			}
			log.error("정기 배송 {} {} 회차 생성 실패 (DB 제약)", recurringId, serviceDate, e); // 그 밖의 제약 위반은 숨기지 않음
			return new Result(0, 0, 1);
		} catch (RuntimeException e) {
			log.error("정기 배송 {} {} 회차 생성 실패", recurringId, serviceDate, e);
			return new Result(0, 0, 1);
		}
	}
}
