package com.bootcamp.backend.assignment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.bootcamp.backend.assignment.dto.ApplicationResponse;
import com.bootcamp.backend.assignment.dto.ApplyRequest;
import com.bootcamp.backend.assignment.dto.SelectResponse;
import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.service.ApplicationReviewService;
import com.bootcamp.backend.assignment.service.ApplicationService;
import com.bootcamp.backend.assignment.service.AssignmentCreator;
import com.bootcamp.backend.assignment.service.AssignmentDecisionService;
import com.bootcamp.backend.assignment.service.DirectAssignmentService;
import com.bootcamp.backend.assignment.service.RecurringOfferAcceptance;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.support.TestAssignments;
import com.bootcamp.backend.support.Ver18Database;
import com.bootcamp.backend.support.Ver18SpringTest;

import jakarta.persistence.EntityManager;

/**
 * 4-4 T5 동시성: 실제 스레드 · 실제 커밋. 두 호출을 CountDownLatch 로 같이 출발시키고, 모든 Future 는 20초 제한.
 * 경주마다 ROUNDS 번 (매번 새 준비 데이터, finally 에서 지움), 누가 이겼는지 "[T5] ..." 줄로 출력.
 * 순서를 정해서 확인해야 하는 2개(지원끼리 안 막힘 · 차 넘겨받기)는 열어 둔 트랜잭션으로 순서를 고정.
 * 준비 데이터: 이 테스트만의 회사(화주 겸 운송사) + ADMIN 1명(요청 보낸 사람 = 선정 · 취소 · 직접 배차),
 *   소속 없는 기사(본인 차 CARGO 5톤) · 회사 직영 기사(회사 차).
 */
class P3ConcurrencyTest extends Ver18SpringTest {

	private static final int ROUNDS = 5;
	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	private static final BigDecimal FIVE = new BigDecimal("5.00");
	private static final AtomicInteger SEQ = new AtomicInteger();

	private static final String TAKEN = "이미 배차된 요청입니다.";
	private static final String AUTO_REJECT = "다른 기사님이 선정되었습니다.";
	private static final String NOT_FOUND = "요청을 찾을 수 없습니다.";
	private static final String NO_VEHICLE = "요청 조건에 맞는 승인된 운행 가능 차량이 없습니다.";
	private static final String TOO_MANY = "진행 중인 운송이 3건이라 더 수락할 수 없습니다.";
	private static final String NOT_PENDING_ACCEPT = "수락 대기 중인 배차만 수락할 수 있습니다.";

	@Autowired
	JdbcTemplate jdbc;
	@Autowired
	ApplicationService applicationService;
	@Autowired
	ApplicationReviewService reviewService;
	@Autowired
	AssignmentDecisionService decisionService;
	@Autowired
	DirectAssignmentService directService;
	@Autowired
	RecurringOfferAcceptance offerAcceptance;
	@Autowired
	AssignmentCreator assignmentCreator;
	@Autowired
	EntityManager em;
	@Autowired
	PlatformTransactionManager txManager;

	// ===== 1. 같은 요청에 두 기사가 동시에 지원 =====

	@Test
	void 두_기사가_같은_요청에_동시에_지원하면_둘_다_PENDING() throws Exception {
		Tally tally = new Tally("1 apply+apply");
		for (int round = 0; round < ROUNDS; round++) {
			World w = new World();
			try {
				long s = w.shipment(pickup(0), "REQUESTED");
				DriverRef d1 = w.driverWithOwnCar();
				DriverRef d2 = w.driverWithOwnCar();
				Object[] r = race(() -> apply(d1, s), () -> apply(d2, s));
				assertTrue(r[0] instanceof ApplicationResponse, String.valueOf(r[0]));
				assertTrue(r[1] instanceof ApplicationResponse, String.valueOf(r[1]));
				assertEquals(2, count("select count(*) from shipment_applications where shipment_id = " + s
						+ " and status = 'PENDING'"));
				tally.add("both PENDING");
			} finally {
				w.cleanUp();
			}
		}
		tally.print();
	}

	/**
	 * 지원은 요청 행을 FOR SHARE 로만 잡음 → 기사 A 의 지원 트랜잭션이 아직 커밋 전이어도 기사 B 의 지원이 바로 끝나야 함.
	 * (FOR UPDATE 였다면 B 는 A 를 기다리다 3초 잠금 제한에 걸림)
	 */
	@Test
	void 지원_트랜잭션이_열려_있어도_다른_기사의_지원은_기다리지_않는다() throws Exception {
		Tally tally = new Tally("1b apply while other apply open");
		for (int round = 0; round < ROUNDS; round++) {
			World w = new World();
			ExecutorService pool = Executors.newSingleThreadExecutor();
			CountDownLatch aApplied = new CountDownLatch(1);
			CountDownLatch release = new CountDownLatch(1);
			try {
				long s = w.shipment(pickup(0), "REQUESTED");
				DriverRef d1 = w.driverWithOwnCar();
				DriverRef d2 = w.driverWithOwnCar();
				Future<Object> a = pool.submit(() -> new TransactionTemplate(txManager).execute(tx -> {
					ApplicationResponse res = apply(d1, s);
					aApplied.countDown();
					await(release);
					return res;
				}));
				assertTrue(aApplied.await(20, TimeUnit.SECONDS), "A 의 지원이 끝나지 않음");

				long started = System.nanoTime();
				ApplicationResponse b = apply(d2, s); // A 는 아직 커밋 전 (요청 행 FOR SHARE 를 잡고 있음)
				long ms = (System.nanoTime() - started) / 1_000_000;
				assertTrue(ms < 2_000, "B 가 A 를 기다림: " + ms + "ms");
				assertEquals("PENDING", b.status().name());
				assertEquals(1, count("select count(*) from shipment_applications where shipment_id = " + s),
						"A 는 아직 안 보임 (커밋 전)");

				release.countDown();
				assertTrue(outcome(a) instanceof ApplicationResponse);
				assertEquals(2, count("select count(*) from shipment_applications where shipment_id = " + s
						+ " and status = 'PENDING'"));
				tally.add("B finished while A open");
			} finally {
				release.countDown();
				pool.shutdownNow();
				w.cleanUp();
			}
		}
		tally.print();
	}

	// ===== 2. 같은 요청의 두 지원서를 동시에 선정 =====

	@Test
	void 같은_요청의_두_지원서를_동시에_선정하면_하나만_되고_나머지는_자동_거절() throws Exception {
		Tally tally = new Tally("2 select+select");
		for (int round = 0; round < ROUNDS; round++) {
			World w = new World();
			try {
				long s = w.shipment(pickup(0), "REQUESTED");
				long a1 = w.app(s, w.driverWithOwnCar());
				long a2 = w.app(s, w.driverWithOwnCar());
				Object[] r = race(() -> select(w, a1), () -> select(w, a2));

				int winner = winnerOf(r);
				Object loser = r[1 - winner];
				assertError(HttpStatus.CONFLICT, TAKEN, loser);
				long won = winner == 0 ? a1 : a2;
				long lost = winner == 0 ? a2 : a1;
				assertEquals(1, activeAssignments(s));
				assertEquals("SELECTED", appCol(won, "status"));
				assertEquals("REJECTED|" + AUTO_REJECT, appCol(lost, "status") + "|" + appCol(lost, "rejection_reason"));
				tally.add(winner == 0 ? "app1 won" : "app2 won");
			} finally {
				w.cleanUp();
			}
		}
		tally.print();
	}

	// ===== 3. 묶음: 남은 두 행을 동시에 선정 =====

	@Test
	void 묶음의_남은_두_행을_동시에_선정하면_둘_다_되고_나머지_지원서는_한_번만_거절() throws Exception {
		Tally tally = new Tally("3 bundle select+select");
		for (int round = 0; round < ROUNDS; round++) {
			World w = new World();
			try {
				UUID g = UUID.randomUUID();
				long rowA = w.grouped(w.shipment(pickup(0), "REQUESTED"), g); // 기준 행 (번호가 더 작음)
				long rowB = w.grouped(w.shipment(pickup(0), "REQUESTED"), g);
				long a1 = w.app(rowA, w.driverWithOwnCar());
				long a2 = w.app(rowB, w.driverWithOwnCar());
				DriverRef d3 = w.driverWithOwnCar();
				DriverRef d4 = w.driverWithOwnCar();
				long a3 = w.app(rowA, d3);
				long a4 = w.app(rowB, d4);

				Object[] r = race(() -> select(w, a1), () -> select(w, a2));
				assertTrue(r[0] instanceof SelectResponse, String.valueOf(r[0]));
				assertTrue(r[1] instanceof SelectResponse, String.valueOf(r[1]));

				assertEquals(1, activeAssignments(rowA));
				assertEquals(1, activeAssignments(rowB));
				assertEquals("SELECTED|SELECTED", appCol(a1, "status") + "|" + appCol(a2, "status"));
				assertNotEquals(appCol(a1, "shipment_id"), appCol(a2, "shipment_id"), "서로 다른 행");
				for (long a : new long[] { a3, a4 }) {
					assertEquals("REJECTED|" + AUTO_REJECT, appCol(a, "status") + "|" + appCol(a, "rejection_reason"));
				}
				for (DriverRef d : new DriverRef[] { d3, d4 }) {
					assertEquals(1, count("select count(*) from notifications where user_id = " + d.userId()
							+ " and type = 'APPLICATION_REJECTED'"), "거절 알림은 딱 한 번");
				}
				// 먼저 커밋한 쪽 = 배차 번호가 작은 쪽
				long first = jdbc.queryForObject("""
						select shipment_application_id from shipment_assignments
						where shipment_id in (?, ?) order by shipment_assignment_id limit 1""", Long.class, rowA, rowB);
				tally.add(first == a1 ? "row A select first" : "row B select first");
			} finally {
				w.cleanUp();
			}
		}
		tally.print();
	}

	// ===== 4. 같은 기사를 두 요청에 동시에 선정 =====

	@Test
	void 같은_기사를_3시간_안의_두_요청에_동시에_선정하면_하나만_되고_나머지는_일정_충돌_400() throws Exception {
		Tally tally = new Tally("4a same driver, pickups 2h apart");
		for (int round = 0; round < ROUNDS; round++) {
			World w = new World();
			try {
				DriverRef d = w.driverWithOwnCar();
				long s1 = w.shipment(pickup(0), "REQUESTED");
				long s2 = w.shipment(pickup(0).plusHours(2), "REQUESTED");
				long a1 = w.app(s1, d);
				long a2 = w.app(s2, d);
				Object[] r = race(() -> select(w, a1), () -> select(w, a2));

				int winner = winnerOf(r);
				BusinessException e = assertError(HttpStatus.BAD_REQUEST, null, r[1 - winner]);
				assertTrue(e.getMessage().endsWith("운송과 시간이 겹칩니다."), e.getMessage());
				assertEquals(1, count("select count(*) from shipment_assignments where driver_id = " + d.driverId()));
				assertEquals("PENDING", appCol(winner == 0 ? a2 : a1, "status"), "진 쪽 지원서는 그대로");
				tally.add(winner == 0 ? "request1 won" : "request2 won");
			} finally {
				w.cleanUp();
			}
		}
		tally.print();
	}

	@Test
	void 진행_중_2건인_기사를_두_요청에_동시에_선정하면_하나만_되고_나머지는_3건_400() throws Exception {
		Tally tally = new Tally("4b driver with 2 active, two selects");
		for (int round = 0; round < ROUNDS; round++) {
			World w = new World();
			try {
				DriverRef d = w.driverWithOwnCar();
				w.existingAssignment(d, pickup(10));
				w.existingAssignment(d, pickup(12));
				long a1 = w.app(w.shipment(pickup(0), "REQUESTED"), d);
				long a2 = w.app(w.shipment(pickup(4), "REQUESTED"), d);
				Object[] r = race(() -> select(w, a1), () -> select(w, a2));

				int winner = winnerOf(r);
				assertError(HttpStatus.BAD_REQUEST, TOO_MANY, r[1 - winner]);
				assertEquals(3, count("select count(*) from shipment_assignments where driver_id = " + d.driverId()
						+ " and status in ('PENDING', 'ACCEPTED', 'DEPARTED', 'PICKED_UP')"));
				tally.add(winner == 0 ? "request1 won" : "request2 won");
			} finally {
				w.cleanUp();
			}
		}
		tally.print();
	}

	// ===== 5. 회사 차를 넘겨받는 중의 선정 (차 행 잠금) =====

	/**
	 * 한 회사 차는 한 번에 한 기사에게만 배정됨 (ux_vehicle_one_active_assignment) → 두 기사가 같은 차를 "동시에" 들고 있을 수 없음.
	 * 차 행 잠금이 막는 실제 경우: 기사 1 의 선정이 그 차를 잡고 커밋 전인데, 그 사이 차가 기사 2 에게 넘어가 기사 2 가 겹치는 요청에 선정됨.
	 * 1. 기사 1 선정 (열어 둔 트랜잭션 = 차 행 잠금 유지)  2. 다른 연결로 차 배정을 기사 2 로 넘기고 커밋
	 * 3. 기사 2 선정 → 아직 기사 1 배차가 안 보여 그 차를 고르고 차 행에서 기다림 (pg_stat_activity 로 확인)
	 * 4. 기사 1 커밋 → 기사 2 는 잠근 뒤 다시 검사해서 400 차량 없음
	 */
	@Test
	void 회사_차를_넘겨받는_중에_겹치는_요청에_선정되면_차_행_잠금으로_하나만_된다() throws Exception {
		Tally tally = new Tally("5 truck handover (vehicle row lock)");
		for (int round = 0; round < ROUNDS; round++) {
			World w = new World();
			ExecutorService pool = Executors.newFixedThreadPool(2);
			CountDownLatch firstSelected = new CountDownLatch(1);
			CountDownLatch release = new CountDownLatch(1);
			try {
				CompanyDriver cd1 = w.companyDriver();
				CompanyDriver cd2 = w.companyDriverWithoutCar();
				long truck = cd1.vehicleId();
				long handoverRow = w.endedAssignment(truck, cd2); // 기사 2 의 지난 배정 행 (넘겨받을 때 다시 엶)
				long s1 = w.shipment(pickup(0), "REQUESTED");
				long s2 = w.shipment(pickup(0).plusHours(1), "REQUESTED");
				long a1 = w.app(s1, cd1.driver());
				long a2 = w.app(s2, cd2.driver());

				Future<Object> first = pool.submit(() -> new TransactionTemplate(txManager).execute(tx -> {
					Object res = select(w, a1);
					firstSelected.countDown();
					await(release);
					return res;
				}));
				assertTrue(firstSelected.await(20, TimeUnit.SECONDS), "기사 1 선정이 끝나지 않음");

				// 2. 차 넘기기 (FK 칸은 안 바꾸는 UPDATE 2개 → 기사 1 트랜잭션의 차 행 잠금과 안 부딪힘)
				new TransactionTemplate(txManager).executeWithoutResult(tx -> {
					jdbc.update("update vehicle_assignments set ended_at = localtimestamp where vehicle_id = ? and ended_at is null",
							truck);
					jdbc.update("update vehicle_assignments set ended_at = null, assigned_at = localtimestamp where assignment_id = ?",
							handoverRow);
				});

				Future<Object> second = pool.submit(() -> select(w, a2));
				waitUntilLockWait("vehicles", second);
				release.countDown();

				Object r1 = outcome(first);
				Object r2 = outcome(second);
				assertTrue(r1 instanceof SelectResponse, String.valueOf(r1));
				assertError(HttpStatus.BAD_REQUEST, NO_VEHICLE, r2);
				assertEquals(1, count("select count(*) from shipment_assignments where vehicle_id = " + truck));
				assertEquals("PENDING", appCol(a2, "status"));
				tally.add("first holder won");
			} finally {
				release.countDown();
				pool.shutdownNow();
				w.cleanUp();
			}
		}
		tally.print();
	}

	// ===== 6. 지원과 선정이 같은 요청에 동시에 =====

	@Test
	void 지원과_선정이_동시에_오면_선정_뒤_PENDING_지원서가_남지_않는다() throws Exception {
		Tally tally = new Tally("6 apply vs select");
		for (int round = 0; round < ROUNDS; round++) {
			World w = new World();
			try {
				long s = w.shipment(pickup(0), "REQUESTED");
				long a1 = w.app(s, w.driverWithOwnCar());
				DriverRef late = w.driverWithOwnCar();
				Object[] r = race(() -> apply(late, s), () -> select(w, a1));

				assertTrue(r[1] instanceof SelectResponse, String.valueOf(r[1]));
				assertEquals("ASSIGNED", shipmentStatus(s));
				assertEquals(0, count("select count(*) from shipment_applications where shipment_id = " + s
						+ " and status = 'PENDING'"), "배차된 단독 요청에 PENDING 지원서가 남으면 안 됨");
				if (r[0] instanceof ApplicationResponse late1) {
					assertEquals("REJECTED|" + AUTO_REJECT, appCol(late1.shipmentApplicationId(), "status") + "|"
							+ appCol(late1.shipmentApplicationId(), "rejection_reason"));
					tally.add("apply first, then auto-rejected");
				} else {
					assertError(HttpStatus.NOT_FOUND, NOT_FOUND, r[0]);
					assertEquals(0, count("select count(*) from shipment_applications where shipment_id = " + s
							+ " and driver_id = " + late.driverId()));
					tally.add("select first, apply 404");
				}
			} finally {
				w.cleanUp();
			}
		}
		tally.print();
	}

	/** 6b. 경주에서는 지원이 거의 늘 먼저라, 선정이 먼저인 순서를 고정해서 확인: 지원은 요청 행에서 기다렸다가 404, 지원서 안 생김 */
	@Test
	void 선정이_요청_행을_잡고_있으면_지원은_기다렸다가_404() throws Exception {
		Tally tally = new Tally("6b select holds row, then apply");
		for (int round = 0; round < ROUNDS; round++) {
			World w = new World();
			ExecutorService pool = Executors.newFixedThreadPool(2);
			CountDownLatch selected = new CountDownLatch(1);
			CountDownLatch release = new CountDownLatch(1);
			try {
				long s = w.shipment(pickup(0), "REQUESTED");
				long a1 = w.app(s, w.driverWithOwnCar());
				DriverRef late = w.driverWithOwnCar();
				Future<Object> first = pool.submit(() -> new TransactionTemplate(txManager).execute(tx -> {
					Object res = select(w, a1);
					selected.countDown();
					await(release);
					return res;
				}));
				assertTrue(selected.await(20, TimeUnit.SECONDS), "선정이 끝나지 않음");
				Future<Object> applying = pool.submit(() -> apply(late, s));
				waitUntilLockWait("shipments", applying);
				release.countDown();

				assertTrue(outcome(first) instanceof SelectResponse);
				assertError(HttpStatus.NOT_FOUND, NOT_FOUND, outcome(applying));
				assertEquals(0, count("select count(*) from shipment_applications where shipment_id = " + s
						+ " and status = 'PENDING'"));
				tally.add("apply waited, then 404");
			} finally {
				release.countDown();
				pool.shutdownNow();
				w.cleanUp();
			}
		}
		tally.print();
	}

	// ===== 7. 기사 수락 · 거절과 회사 취소 =====

	/** 7a. 수락이 먼저면 회사 취소(ACCEPTED 도 가능)도 됨, 취소가 먼저면 수락 409. 어느 쪽이든 끝은 CANCELLED + REQUESTED */
	@Test
	void 기사_수락과_회사_취소가_동시에_오면_끝은_언제나_CANCELLED() throws Exception {
		Tally tally = new Tally("7a accept vs company cancel");
		for (int round = 0; round < ROUNDS; round++) {
			World w = new World();
			try {
				CompanyDriver cd = w.companyDriver();
				long s = w.shipment(pickup(0), "REQUESTED");
				long asg = w.pendingAssignment(s, cd);
				Object[] r = race(() -> decisionService.accept(cd.driver().userId(), asg),
						() -> decisionService.cancelByCompany(w.admin, s, asg, "동시에 취소"));

				assertTrue(!(r[1] instanceof Throwable), "회사 취소는 PENDING · ACCEPTED 모두 가능: " + r[1]);
				assertEquals("CANCELLED", assignmentStatus(asg));
				assertEquals("REQUESTED", shipmentStatus(s));
				List<String> hist = assignmentHistory(asg);
				if (r[0] instanceof Throwable) {
					assertError(HttpStatus.CONFLICT, NOT_PENDING_ACCEPT, r[0]);
					assertEquals(List.of("->PENDING", "PENDING>CANCELLED"), hist);
					tally.add("cancel first, accept 409");
				} else {
					assertEquals(List.of("->PENDING", "PENDING>ACCEPTED", "ACCEPTED>CANCELLED"), hist);
					tally.add("accept first, then cancel");
				}
			} finally {
				w.cleanUp();
			}
		}
		tally.print();
	}

	/** 7b. 기사 거절(PENDING 만)과 회사 취소: 정확히 하나만 되고 나머지는 409 */
	@Test
	void 기사_거절과_회사_취소가_동시에_오면_하나만_되고_나머지는_409() throws Exception {
		Tally tally = new Tally("7b driver reject vs company cancel");
		for (int round = 0; round < ROUNDS; round++) {
			World w = new World();
			try {
				CompanyDriver cd = w.companyDriver();
				long s = w.shipment(pickup(0), "REQUESTED");
				long asg = w.pendingAssignment(s, cd);
				Object[] r = race(() -> decisionService.reject(cd.driver().userId(), asg, "사정이 생겼습니다"),
						() -> decisionService.cancelByCompany(w.admin, s, asg, "동시에 취소"));

				int winner = winnerOf(r);
				assertError(HttpStatus.CONFLICT, null, r[1 - winner]);
				assertEquals(winner == 0 ? "REJECTED" : "CANCELLED", assignmentStatus(asg));
				assertEquals("REQUESTED", shipmentStatus(s));
				assertEquals(1, count("select count(*) from shipment_status_histories where shipment_id = " + s
						+ " and target_type = 'SHIPMENT' and from_status = 'ASSIGNED' and to_status = 'REQUESTED'"));
				tally.add(winner == 0 ? "reject won" : "cancel won");
			} finally {
				w.cleanUp();
			}
		}
		tally.print();
	}

	// ===== 8. 정기 우선 제안 수락과 회사 직접 배차 =====

	/** 제안이 걸린 요청은 직접 배차가 409 (제안 대기 중 / 이미 배차) → 제안 수락이 늘 이김, 배차는 1건 */
	@Test
	void 우선_제안_수락과_직접_배차가_동시에_오면_제안이_이기고_배차는_1건() throws Exception {
		Tally tally = new Tally("8 offer accept vs direct assign");
		for (int round = 0; round < ROUNDS; round++) {
			World w = new World();
			try {
				DriverRef preferred = w.driverWithOwnCar();
				CompanyDriver cd = w.companyDriver();
				long s = w.shipment(pickup(0), "REQUESTED");
				long offer = w.offer(s, preferred);
				Object[] r = race(() -> offerAcceptance.accept(preferred.userId(), offer),
						() -> directService.assign(w.admin, s, cd.driver().driverId(), null));

				assertTrue(r[0] instanceof Long, "제안 수락이 이겨야 함: " + r[0]);
				BusinessException e = assertError(HttpStatus.CONFLICT, null, r[1]);
				assertEquals(1, activeAssignments(s));
				assertEquals(String.valueOf(preferred.driverId()) + "|ACCEPTED", jdbc.queryForObject(
						"select driver_id || '|' || status from shipment_assignments where shipment_id = ?", String.class, s));
				assertEquals("ACCEPTED", jdbc.queryForObject("select status from recurring_shipment_offers where offer_id = ?",
						String.class, offer));
				tally.add("offer won, direct 409: " + e.getMessage());
			} finally {
				w.cleanUp();
			}
		}
		tally.print();
	}

	// ===== 호출 =====

	private ApplicationResponse apply(DriverRef d, long shipmentId) {
		return applicationService.apply(d.userId(), shipmentId, new ApplyRequest(null, null));
	}

	private Object select(World w, long applicationId) {
		return reviewService.select(w.admin, applicationId, null);
	}

	// ===== 경주 도우미 =====

	/** 두 호출을 같이 출발 → [a 결과 또는 예외, b 결과 또는 예외] */
	private static Object[] race(Callable<?> a, Callable<?> b) throws InterruptedException {
		ExecutorService pool = Executors.newFixedThreadPool(2);
		try {
			CountDownLatch ready = new CountDownLatch(2);
			CountDownLatch start = new CountDownLatch(1);
			Future<Object> fa = pool.submit(() -> {
				ready.countDown();
				start.await();
				return a.call();
			});
			Future<Object> fb = pool.submit(() -> {
				ready.countDown();
				start.await();
				return b.call();
			});
			assertTrue(ready.await(10, TimeUnit.SECONDS), "스레드가 준비되지 않음");
			start.countDown();
			return new Object[] { outcome(fa), outcome(fb) };
		} finally {
			pool.shutdownNow();
		}
	}

	private static Object outcome(Future<Object> f) throws InterruptedException {
		try {
			return f.get(20, TimeUnit.SECONDS);
		} catch (ExecutionException e) {
			return e.getCause();
		} catch (TimeoutException e) {
			f.cancel(true);
			throw new AssertionError("20초 안에 끝나지 않음 (잠금 대기?)", e);
		}
	}

	/** 결과 하나만 정상이어야 함 → 그 번호 (0 또는 1) */
	private static int winnerOf(Object[] r) {
		boolean ok0 = !(r[0] instanceof Throwable);
		boolean ok1 = !(r[1] instanceof Throwable);
		assertTrue(ok0 ^ ok1, "정확히 하나만 성공해야 함: " + describe(r[0]) + " / " + describe(r[1]));
		return ok0 ? 0 : 1;
	}

	/** BusinessException 이고 상태 · (주어지면) 메시지가 맞는지. 다른 예외(잠금 시간 초과 등)는 그대로 실패 */
	private static BusinessException assertError(HttpStatus status, String messageOrNull, Object result) {
		if (!(result instanceof BusinessException e)) {
			throw new AssertionError("BusinessException " + status + " 이어야 함: " + describe(result),
					result instanceof Throwable t ? t : null);
		}
		assertEquals(status, e.getStatus(), e.getMessage());
		if (messageOrNull != null) {
			assertEquals(messageOrNull, e.getMessage());
		}
		return e;
	}

	private static String describe(Object o) {
		return o instanceof Throwable t ? t.getClass().getSimpleName() + ": " + t.getMessage() : String.valueOf(o);
	}

	private static void await(CountDownLatch latch) {
		try {
			if (!latch.await(20, TimeUnit.SECONDS)) {
				throw new AssertionError("기다리다 시간 초과");
			}
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw new IllegalStateException(e);
		}
	}

	/**
	 * 다른 연결이 이 표의 행 잠금을 기다리는 중이 될 때까지 (최대 10초).
	 * 앱 연결 풀은 2개(application.properties) → 열어 둔 트랜잭션 + 기다리는 쪽이 둘 다 쓰고 있으므로 풀 밖의 연결로 봄.
	 * 쿼리 글자로 찾지 않음 (pg_stat_activity.query 는 1024바이트에서 잘려 긴 shipments 조회는 FROM 이 안 보임)
	 * → 다른 연결에 막혀 있고(pg_blocking_pids) 그 표에 잠금을 걸고 있는 연결
	 */
	private void waitUntilLockWait(String table, Future<Object> waiter) throws Exception {
		long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(10);
		try (Connection c = Ver18Database.get().getPostgresDatabase().getConnection();
				PreparedStatement st = c.prepareStatement("""
						select count(*) from pg_stat_activity a
						where cardinality(pg_blocking_pids(a.pid)) > 0
						  and exists (select 1 from pg_locks l where l.pid = a.pid and l.relation = ?::regclass)""")) {
			st.setString(1, table);
			while (System.nanoTime() < deadline) {
				if (waiter.isDone()) {
					fail(table + " 잠금을 기다리기 전에 끝남: " + describe(outcome(waiter)));
				}
				try (ResultSet rs = st.executeQuery()) {
					if (rs.next() && rs.getInt(1) > 0) {
						return;
					}
				}
				Thread.sleep(20);
			}
		}
		fail(table + " 행 잠금을 기다리는 연결이 없음");
	}

	/** 경주별 결과 세기 → "[T5] 이름: 결과=횟수, ..." */
	private static final class Tally {
		private final String name;
		private final Map<String, Integer> counts = new TreeMap<>();

		Tally(String name) {
			this.name = name;
		}

		void add(String outcome) {
			counts.merge(outcome, 1, Integer::sum);
		}

		void print() {
			System.out.println("[T5] " + name + ": " + counts);
		}
	}

	// ===== 조회 =====

	private static LocalDateTime pickup(int daysAfterBase) {
		return LocalDateTime.now(SEOUL).truncatedTo(ChronoUnit.DAYS).plusDays(3 + daysAfterBase).plusHours(10);
	}

	private int count(String sql) {
		return jdbc.queryForObject(sql, Integer.class);
	}

	private int activeAssignments(long shipmentId) {
		return count("select count(*) from shipment_assignments where shipment_id = " + shipmentId
				+ " and status not in ('REJECTED', 'CANCELLED')");
	}

	private String appCol(long applicationId, String column) {
		return jdbc.queryForObject("select " + column + "::text from shipment_applications where shipment_application_id = ?",
				String.class, applicationId);
	}

	private String assignmentStatus(long assignmentId) {
		return jdbc.queryForObject("select status from shipment_assignments where shipment_assignment_id = ?",
				String.class, assignmentId);
	}

	private String shipmentStatus(long shipmentId) {
		return jdbc.queryForObject("select status from shipments where shipment_id = ?", String.class, shipmentId);
	}

	/** "->PENDING", "PENDING>ACCEPTED" … 기록 순서대로 */
	private List<String> assignmentHistory(long assignmentId) {
		return jdbc.queryForList("""
				select coalesce(from_status, '') || (case when from_status is null then '->' else '>' end) || to_status
				from shipment_status_histories where shipment_assignment_id = ? and target_type = 'ASSIGNMENT'
				order by history_id""", String.class, assignmentId);
	}

	// ===== 준비 데이터 (경주 한 번 분량, 모두 커밋 → cleanUp) =====

	private record DriverRef(long userId, long driverId) {
	}

	private record CompanyDriver(DriverRef driver, long memberId, long vehicleId) {
	}

	private final class World {
		final long company;
		final long admin;
		private final List<Long> users = new ArrayList<>();
		private final List<Long> shipments = new ArrayList<>();

		World() {
			int n = SEQ.incrementAndGet();
			company = jdbc.queryForObject("""
					insert into companies (company_name, business_number, business_type, is_shipper, is_carrier, status,
					                       verification_status, verified_at, created_at)
					values (?, ?, 'CORPORATION', true, true, 'ACTIVE', 'APPROVED', localtimestamp, localtimestamp)
					returning company_id""", Long.class, "동시운송" + n, "P3T5" + n + "-" + System.nanoTime() % 100_000);
			admin = jdbc.queryForObject("""
					insert into users (email, password_hash, name, phone, phone_verified_at, is_requester, terms_agreed_at, terms_version,
					                   privacy_agreed_at, privacy_version, created_at)
					select ?, password_hash, ?, phone, phone_verified_at, true, terms_agreed_at, terms_version, privacy_agreed_at, privacy_version, localtimestamp
					from users where email = 'hwaju@test.com'
					returning user_id""", Long.class, "p3t5-admin-" + n + "-" + UUID.randomUUID() + "@test.com",
					"동시관리자" + n);
			users.add(admin);
			long memberId = jdbc.queryForObject("""
					insert into company_members (user_id, company_id, status, requested_at, approved_at, joined_at)
					values (?, ?, 'ACTIVE', localtimestamp, localtimestamp, localtimestamp)
					returning company_member_id""", Long.class, admin, company);
			jdbc.update("insert into company_member_roles (company_member_id, role) values (?, 'ADMIN')", memberId);
		}

		/** 소속 없는 기사 + 본인 명의 CARGO 5톤 */
		DriverRef driverWithOwnCar() {
			DriverRef d = driver();
			jdbc.update("""
					insert into vehicles (owner_type, owner_user_id, plate_number, vehicle_type, tonnage, has_lift,
					                      verification_status, verified_at, status, created_at)
					values ('USER', ?, ?, 'CARGO', ?, false, 'APPROVED', localtimestamp, 'AVAILABLE', localtimestamp)""",
					d.userId(), "P3T5차" + SEQ.incrementAndGet(), FIVE);
			return d;
		}

		/** 이 회사 직영 기사(DRIVER 역할) + 회사 명의 CARGO 5톤을 그 기사에게 배정 */
		CompanyDriver companyDriver() {
			CompanyDriver cd = companyDriverWithoutCar();
			long v = jdbc.queryForObject("""
					insert into vehicles (owner_type, owner_company_id, plate_number, vehicle_type, tonnage, has_lift,
					                      verification_status, verified_at, status, created_at)
					values ('COMPANY', ?, ?, 'CARGO', ?, false, 'APPROVED', localtimestamp, 'AVAILABLE', localtimestamp)
					returning vehicle_id""", Long.class, company, "P3T5회사차" + SEQ.incrementAndGet(), FIVE);
			jdbc.update("""
					insert into vehicle_assignments (vehicle_id, driver_id, company_member_id, assigned_at)
					values (?, ?, ?, localtimestamp)""", v, cd.driver().driverId(), cd.memberId());
			return new CompanyDriver(cd.driver(), cd.memberId(), v);
		}

		CompanyDriver companyDriverWithoutCar() {
			DriverRef d = driver();
			long memberId = jdbc.queryForObject("""
					insert into company_members (user_id, company_id, affiliation_type, status, requested_at, approved_at, joined_at)
					values (?, ?, 'DIRECT', 'ACTIVE', localtimestamp, localtimestamp, localtimestamp)
					returning company_member_id""", Long.class, d.userId(), company);
			jdbc.update("insert into company_member_roles (company_member_id, role) values (?, 'DRIVER')", memberId);
			return new CompanyDriver(d, memberId, 0);
		}

		/** 이 차를 기사에게 배정했다가 끝낸 행 (차 넘기기에서 다시 엶) */
		long endedAssignment(long vehicleId, CompanyDriver cd) {
			return jdbc.queryForObject("""
					insert into vehicle_assignments (vehicle_id, driver_id, company_member_id, assigned_at, ended_at)
					values (?, ?, ?, localtimestamp - interval '2 hours', localtimestamp - interval '1 hour')
					returning assignment_id""", Long.class, vehicleId, cd.driver().driverId(), cd.memberId());
		}

		private DriverRef driver() {
			int n = SEQ.incrementAndGet();
			long userId = jdbc.queryForObject("""
					insert into users (email, password_hash, name, phone, phone_verified_at, is_driver, terms_agreed_at, terms_version,
					                   privacy_agreed_at, privacy_version, created_at)
					select ?, password_hash, ?, phone, phone_verified_at, true, terms_agreed_at, terms_version, privacy_agreed_at, privacy_version, localtimestamp
					from users where email = 'choi@test.com'
					returning user_id""", Long.class, "p3t5-" + n + "-" + UUID.randomUUID() + "@test.com", "동시기사" + n);
			users.add(userId);
			long driverId = jdbc.queryForObject("""
					insert into drivers (user_id, main_location, license_number, license_expiry_date, freight_certificate_number,
					                     operates_independently, verification_status, verified_at, is_drivable, created_at)
					values (?, '경기', ?, ?, ?, false, 'APPROVED', localtimestamp, true, localtimestamp)
					returning driver_id""", Long.class, userId, "P3T5-LIC-" + n + "-" + userId,
					LocalDateTime.now(SEOUL).toLocalDate().plusYears(3), "P3T5-CERT-" + n + "-" + userId);
			return new DriverRef(userId, driverId);
		}

		/** 시드① 을 복사한 이 회사 요청 (보낸 사람 = admin, CARGO 5톤, 상온) */
		long shipment(LocalDateTime pickupAt, String status) {
			String cols = String.join(", ", jdbc.queryForList("""
					select column_name from information_schema.columns
					where table_name = 'shipments' and column_name <> 'shipment_id' order by ordinal_position""",
					String.class));
			long id = jdbc.queryForObject("insert into shipments (" + cols + ") select " + cols
					+ " from shipments where title like '[시드①]%' returning shipment_id", Long.class);
			shipments.add(id);
			LocalDateTime requestedAt = LocalDateTime.now(SEOUL).minusHours(1);
			jdbc.update("""
					update shipments set title = ?, status = ?, pickup_at = ?, requested_at = ?, excluded_cargo_confirmed_at = ?,
					       updated_at = null, delivery_at = null, delivery_due_at = null, group_id = null,
					       required_vehicle_type = 'CARGO', required_tonnage = 5.00, requires_lift = false,
					       request_type = 'COMPANY', sender_company_id = ?, sender_user_id = ?, created_by_user_id = ?
					where shipment_id = ?""", "[P3T5] " + id, status, pickupAt, requestedAt, requestedAt, company, admin,
					admin, id);
			return id;
		}

		long grouped(long shipmentId, UUID groupId) {
			jdbc.update("update shipments set group_id = ? where shipment_id = ?", groupId, shipmentId);
			return shipmentId;
		}

		/** 차 미지정 PENDING 지원서 */
		long app(long shipmentId, DriverRef d) {
			return jdbc.queryForObject("""
					insert into shipment_applications (shipment_id, driver_id, status, applied_at)
					values (?, ?, 'PENDING', ?) returning shipment_application_id""", Long.class, shipmentId,
					d.driverId(), LocalDateTime.now(SEOUL).minusMinutes(30));
		}

		/** 기사 본인 차로 이미 잡혀 있는 진행 중 배차 (ASSIGNED 요청 + ACCEPTED 배차) */
		void existingAssignment(DriverRef d, LocalDateTime pickupAt) {
			long s = shipment(pickupAt, "ASSIGNED");
			jdbc.update("""
					insert into shipment_assignments (shipment_id, driver_id, vehicle_id, assigned_by_user_id, status, assigned_at, accepted_at)
					select ?, ?, (select vehicle_id from vehicles where owner_user_id = ?), ?, 'ACCEPTED', requested_at, requested_at
					from shipments where shipment_id = ?""", s, d.driverId(), d.userId(), admin, s);
		}

		/** 회사 직접 배차 모양의 PENDING 배차 (실제 배차 생성 함수, 커밋) */
		long pendingAssignment(long shipmentId, CompanyDriver cd) {
			return new TransactionTemplate(txManager).execute(tx -> TestAssignments.create(em, assignmentCreator,
					shipmentId, cd.driver().driverId(), cd.vehicleId(), null, admin, AssignmentStatus.PENDING));
		}

		/** 이 기사에게 걸린 대기 중 정기 우선 제안 (기한 2시간) */
		long offer(long shipmentId, DriverRef d) {
			LocalDateTime now = LocalDateTime.now();
			return jdbc.queryForObject("""
					insert into recurring_shipment_offers (shipment_id, driver_id, offered_at, expires_at, status)
					values (?, ?, ?, ?, 'PENDING') returning offer_id""", Long.class, shipmentId, d.driverId(),
					now.minusMinutes(1), now.plusHours(2));
		}

		/** 요청에 걸린 것 → 요청 → 회사 차 · 배정 → 소속 → 기사 · 회원 → 회사 */
		void cleanUp() {
			for (long s : shipments) {
				jdbc.update("delete from notifications where shipment_id = ?", s);
				jdbc.update("delete from shipment_status_histories where shipment_id = ?", s);
				jdbc.update("delete from recurring_shipment_offers where shipment_id = ?", s);
				jdbc.update("""
						delete from shipment_stop_executions where shipment_assignment_id in
						  (select shipment_assignment_id from shipment_assignments where shipment_id = ?)""", s);
				jdbc.update("delete from shipment_assignments where shipment_id = ?", s);
				jdbc.update("delete from shipment_applications where shipment_id = ?", s);
				jdbc.update("delete from shipments where shipment_id = ?", s);
			}
			for (long u : users) {
				jdbc.update("delete from notifications where user_id = ?", u);
				jdbc.update("delete from vehicle_assignments where driver_id in (select driver_id from drivers where user_id = ?)", u);
				jdbc.update("delete from vehicles where owner_user_id = ?", u);
			}
			jdbc.update("delete from vehicle_assignments where vehicle_id in (select vehicle_id from vehicles where owner_company_id = ?)",
					company);
			jdbc.update("delete from vehicles where owner_company_id = ?", company);
			jdbc.update("""
					delete from company_member_roles where company_member_id in
					  (select company_member_id from company_members where company_id = ?)""", company);
			jdbc.update("delete from company_members where company_id = ?", company);
			for (long u : users) {
				jdbc.update("delete from drivers where user_id = ?", u);
				jdbc.update("delete from users where user_id = ?", u);
			}
			jdbc.update("delete from companies where company_id = ?", company);
		}
	}
}
