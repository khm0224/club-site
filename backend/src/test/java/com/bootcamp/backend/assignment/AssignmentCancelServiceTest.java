package com.bootcamp.backend.assignment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import com.bootcamp.backend.assignment.dto.ApplyRequest;
import com.bootcamp.backend.assignment.dto.AssignmentResponse;
import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentApplicationStatus;
import com.bootcamp.backend.assignment.service.AcceptService;
import com.bootcamp.backend.assignment.service.ApplicationReviewService;
import com.bootcamp.backend.assignment.service.ApplicationService;
import com.bootcamp.backend.assignment.service.AssignmentCreator;
import com.bootcamp.backend.assignment.service.AssignmentDecisionService;
import com.bootcamp.backend.assignment.service.DirectAssignmentService;
import com.bootcamp.backend.assignment.service.TripService;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.support.TestAssignments;
import com.bootcamp.backend.support.Ver18Database;
import com.bootcamp.backend.support.Ver18SpringTest;

import jakarta.persistence.EntityManager;

/**
 * P3-6a 배차 취소 (10번 #3: 출발 전만, 사유 필수) — 기사 취소(ACCEPTED 만) · 회사 취소(PENDING · ACCEPTED).
 * 트랜잭션 안에서 SQL 로 회사 · 담당자 · 기사 · 요청을 만들고 끝나면 되돌림. 잠금 · 동시성 · HTTP 테스트만 실제 커밋 후 finally 에서 지움.
 * 고정 인물: 이 회사 요청의 보낸 사람 = admin, 담당자 dispatcher · requester, 회사 소속 기사 cd(회사 차),
 *   소속 없는 기사 d1(본인 차, 지원 · 선정 경로), 다른 회사 사람 hwaju(외부인).
 */
@Transactional
class AssignmentCancelServiceTest extends Ver18SpringTest {

	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	private static final BigDecimal FIVE = new BigDecimal("5.00");
	private static final AtomicInteger SEQ = new AtomicInteger();

	private static final String NOT_FOUND = "배차를 찾을 수 없습니다.";
	private static final String BEFORE_DEPARTURE = "출발 전에만 취소할 수 있습니다.";
	private static final String PENDING_REJECT_FIRST = "수락 대기 중인 배차는 거절해 주세요.";
	private static final String OUTSIDER = "내 요청의 배차만 취소할 수 있습니다.";
	private static final String ROLE_ONLY = "배차 취소는 회사 관리자 · 배차 담당자만 할 수 있습니다.";
	private static final String REASON_REQUIRED = "취소 사유를 입력해 주세요.";
	private static final String REASON_TOO_LONG = "취소 사유는 500자까지 쓸 수 있습니다.";
	private static final String TOO_MANY = "이 요청에는 더 지원할 수 없습니다.";

	@Autowired
	JdbcTemplate jdbc;
	@Autowired
	EntityManager em;
	@Autowired
	AssignmentDecisionService decisionService;
	@Autowired
	ApplicationReviewService reviewService;
	@Autowired
	ApplicationService applicationService;
	@Autowired
	DirectAssignmentService directService;
	@Autowired
	AcceptService acceptService;
	@Autowired
	TripService tripService;
	@Autowired
	AssignmentCreator assignmentCreator;
	@Autowired
	PlatformTransactionManager txManager;

	private long company;
	private long admin;
	private long dispatcher;
	private long requester;
	private long hwaju;
	private CompanyDriver cd;
	private DriverRef d1;
	private long v1;

	@BeforeEach
	void setUp() {
		int n = SEQ.incrementAndGet();
		company = jdbc.queryForObject("""
				insert into companies (company_name, business_number, business_type, is_shipper, is_carrier, status,
				                       verification_status, verified_at, created_at)
				values (?, ?, 'CORPORATION', true, true, 'ACTIVE', 'APPROVED', localtimestamp, localtimestamp)
				returning company_id""", Long.class, "취소운송" + n, "P36A" + System.nanoTime() % 1_000_000_000L);
		admin = member(company, "ADMIN");
		dispatcher = member(company, "DISPATCHER");
		requester = member(company, "REQUESTER");
		hwaju = jdbc.queryForObject("select user_id from users where email = 'hwaju@test.com'", Long.class);
		cd = companyDriver(company);
		d1 = driver();
		v1 = ownVehicle(d1);
	}

	// ===== 기사 취소 =====

	@Test
	void 기사가_확정_배차를_취소하면_CANCELLED_지원서_CANCELLED_요청_REQUESTED_다시_공개_이력_2행_화주_알림_다시_지원() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long a = app(s, d1.driverId(), "PENDING");
		long id = reviewService.select(dispatcher, a, null).shipmentAssignmentId();
		flushClear();
		decisionService.accept(d1.userId(), id);
		flushClear();
		assertFalse(openIds().contains(s));

		AssignmentResponse r = decisionService.cancelByDriver(d1.userId(), id, "  차량이 고장 났습니다  ");
		flushClear();

		assertEquals(AssignmentStatus.CANCELLED, r.assignmentStatus());
		assertEquals("CANCELLED", assignmentCol(id, "status"));
		assertNotNull(assignmentCol(id, "ended_at"));
		assertEquals("차량이 고장 났습니다", assignmentCol(id, "cancellation_reason"));
		assertEquals("CANCELLED", appCol(a, "status"));
		assertNotNull(appCol(a, "cancelled_at"));
		assertEquals("REQUESTED", shipmentStatus(s));
		assertEquals(List.of("SHIPMENT:REQUESTED>ASSIGNED", "ASSIGNMENT:->PENDING", "ASSIGNMENT:PENDING>ACCEPTED",
				"ASSIGNMENT:ACCEPTED>CANCELLED", "SHIPMENT:ASSIGNED>REQUESTED"), history(s));
		assertEquals(List.of("차량이 고장 났습니다", "차량이 고장 났습니다"), jdbc.queryForList("""
				select reason from shipment_status_histories
				where shipment_id = ? and to_status in ('CANCELLED', 'REQUESTED') and from_status is not null
				order by history_id""", String.class, s));

		List<String> bodies = notifications(admin, "ASSIGNMENT_CANCELLED", s);
		assertEquals(1, bodies.size());
		assertTrue(bodies.get(0).contains(d1.name() + " 기사님이"), bodies.get(0));
		assertTrue(bodies.get(0).contains("배차를 취소했습니다"), bodies.get(0));
		assertTrue(bodies.get(0).contains("사유: 차량이 고장 났습니다"), bodies.get(0));
		assertTrue(bodies.get(0).contains("다시 공개되어 새 지원을 받습니다"), bodies.get(0));

		assertTrue(openIds().contains(s));
		var again = applicationService.apply(d1.userId(), s, new ApplyRequest(null, null));
		assertEquals(ShipmentApplicationStatus.PENDING, again.status());
		assertNotEquals(a, again.shipmentApplicationId());
		assertEquals(2, jdbc.queryForObject(
				"select count(*) from shipment_applications where shipment_id = ? and driver_id = ?", Integer.class, s,
				d1.driverId()));
	}

	/** P3 테스트 마지막 줄: 같은 기사가 다른 트럭으로 다시 가려면 새 지원서 → 새 배차의 트럭은 새 지원서의 트럭 */
	@Test
	void 트럭A로_선정_수락_후_취소하고_트럭B로_재지원해_선정되면_새_배차는_트럭B_예전_행은_CANCELLED_로_남는다() {
		long truckA = v1;
		long truckB = ownVehicle(d1);
		long s = shipment(now().plusDays(3), "REQUESTED");

		long firstApp = applicationService.apply(d1.userId(), s, new ApplyRequest(truckA, null))
				.shipmentApplicationId();
		long first = reviewService.select(dispatcher, firstApp, null).shipmentAssignmentId();
		flushClear();
		decisionService.accept(d1.userId(), first);
		flushClear();
		decisionService.cancelByDriver(d1.userId(), first, "트럭 A 정비");
		flushClear();

		long secondApp = applicationService.apply(d1.userId(), s, new ApplyRequest(truckB, null))
				.shipmentApplicationId();
		long second = reviewService.select(dispatcher, secondApp, null).shipmentAssignmentId();
		flushClear();

		assertNotEquals(firstApp, secondApp);
		assertNotEquals(first, second);
		assertEquals(String.valueOf(truckB), assignmentCol(second, "vehicle_id"));
		assertEquals(String.valueOf(secondApp), assignmentCol(second, "shipment_application_id"));
		assertEquals("PENDING", assignmentCol(second, "status"));
		assertEquals(String.valueOf(truckB), appCol(secondApp, "vehicle_id"));
		assertEquals("SELECTED", appCol(secondApp, "status"));

		assertEquals("CANCELLED", assignmentCol(first, "status"));
		assertEquals(String.valueOf(truckA), assignmentCol(first, "vehicle_id"));
		assertEquals("트럭 A 정비", assignmentCol(first, "cancellation_reason"));
		assertEquals("CANCELLED", appCol(firstApp, "status"));
		assertEquals(String.valueOf(truckA), appCol(firstApp, "vehicle_id"));
		assertEquals("ASSIGNED", shipmentStatus(s));
	}

	@Test
	void 취소된_지원서도_같은_요청_지원_10번에_들어간다() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		for (int i = 0; i < 9; i++) {
			app(s, d1.driverId(), "WITHDRAWN");
		}
		long a = app(s, d1.driverId(), "PENDING"); // 10번째
		long id = reviewService.select(dispatcher, a, null).shipmentAssignmentId();
		flushClear();
		decisionService.accept(d1.userId(), id);
		decisionService.cancelByDriver(d1.userId(), id, "사정이 생겼습니다");
		flushClear();

		assertError(HttpStatus.BAD_REQUEST, TOO_MANY,
				() -> applicationService.apply(d1.userId(), s, new ApplyRequest(null, null)));
	}

	@Test
	void 기사는_수락_대기_배차를_취소하지_못하고_거절하라고_409() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long id = directService.assign(dispatcher, s, cd.driverId(), cd.vehicleId()).shipmentAssignmentId();
		flushClear();

		assertError(HttpStatus.CONFLICT, PENDING_REJECT_FIRST,
				() -> decisionService.cancelByDriver(cd.userId(), id, "취소"));
		assertUnchanged(s, id, "PENDING");
	}

	@Test
	void 기사는_출발한_배차나_끝난_배차를_취소할_수_없다_409() {
		long departed = shipment(now().plusDays(3), "REQUESTED");
		long dep = assignment(departed, cd, AssignmentStatus.ACCEPTED);
		tripService.depart(cd.userId(), dep);
		long rejected = shipment(now().plusDays(4), "REQUESTED");
		long rej = assignment(rejected, cd, AssignmentStatus.PENDING);
		decisionService.reject(cd.userId(), rej, "일정이 안 맞습니다");
		flushClear();

		assertError(HttpStatus.CONFLICT, BEFORE_DEPARTURE, () -> decisionService.cancelByDriver(cd.userId(), dep, "취소"));
		assertError(HttpStatus.CONFLICT, BEFORE_DEPARTURE, () -> decisionService.cancelByDriver(cd.userId(), rej, "취소"));
		flushClear();
		assertEquals("DEPARTED", assignmentCol(dep, "status"));
		assertEquals("ASSIGNED", shipmentStatus(departed));
		assertEquals("REJECTED", assignmentCol(rej, "status"));
	}

	@Test
	void 남의_배차나_없는_배차는_기사_취소_404() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long id = assignment(s, cd, AssignmentStatus.ACCEPTED);

		assertError(HttpStatus.NOT_FOUND, NOT_FOUND, () -> decisionService.cancelByDriver(d1.userId(), id, "취소"));
		assertError(HttpStatus.NOT_FOUND, NOT_FOUND,
				() -> decisionService.cancelByDriver(cd.userId(), Long.MAX_VALUE, "취소"));
		assertUnchanged(s, id, "ACCEPTED");
	}

	@Test
	void 기사_취소_사유는_필수_500자까지() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long id = assignment(s, cd, AssignmentStatus.ACCEPTED);

		for (String bad : new String[] { null, "", "   " }) {
			assertError(HttpStatus.BAD_REQUEST, REASON_REQUIRED, () -> decisionService.cancelByDriver(cd.userId(), id, bad));
		}
		assertError(HttpStatus.BAD_REQUEST, REASON_TOO_LONG,
				() -> decisionService.cancelByDriver(cd.userId(), id, "가".repeat(501)));
		assertUnchanged(s, id, "ACCEPTED");

		assertEquals("가".repeat(500),
				decisionService.cancelByDriver(cd.userId(), id, " " + "가".repeat(500) + " ").cancellationReason());
	}

	@Test
	// f877bf6(미배차 요청 자동 취소) 뒤로: 상차 시각이 지난 요청은 다시 열지 않고 요청까지 자동 취소 (reopenNote)
	void 상차_시각이_지난_뒤_기사가_취소하면_요청도_자동_취소되고_화주_알림에_안내() {
		long s = shipment(now().minusHours(1), "REQUESTED");
		long a = selectedApp(s, d1.driverId(), v1);
		long id = TestAssignments.create(em, assignmentCreator, s, d1.driverId(), v1, a, dispatcher,
				AssignmentStatus.ACCEPTED);

		decisionService.cancelByDriver(d1.userId(), id, "차량 고장");
		flushClear();

		assertEquals("CANCELLED", shipmentStatus(s));
		assertEquals("CANCELLED", appCol(a, "status"));
		assertFalse(openIds().contains(s));
		List<String> bodies = notifications(admin, "ASSIGNMENT_CANCELLED", s);
		assertEquals(1, bodies.size());
		assertTrue(bodies.get(0).contains("상차 시각이 지나 운송 요청도 자동 취소되었습니다"), bodies.get(0));
		assertFalse(bodies.get(0).contains("새 지원을 받습니다"), bodies.get(0));
	}

	// ===== 회사 취소 =====

	@Test
	void 회사가_수락_대기_직접_배차를_취소하면_CANCELLED_요청_REQUESTED_이력_2행_기사_알림() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long id = directService.assign(dispatcher, s, cd.driverId(), cd.vehicleId()).shipmentAssignmentId();
		flushClear();

		AssignmentResponse r = decisionService.cancelByCompany(dispatcher, s, id, " 다른 기사님으로 바꿉니다 ");
		flushClear();

		assertEquals(AssignmentStatus.CANCELLED, r.assignmentStatus());
		assertEquals("CANCELLED", assignmentCol(id, "status"));
		assertNotNull(assignmentCol(id, "ended_at"));
		assertEquals("다른 기사님으로 바꿉니다", assignmentCol(id, "cancellation_reason"));
		assertEquals("REQUESTED", shipmentStatus(s));
		assertEquals(List.of("SHIPMENT:REQUESTED>ASSIGNED", "ASSIGNMENT:->PENDING", "ASSIGNMENT:PENDING>CANCELLED",
				"SHIPMENT:ASSIGNED>REQUESTED"), history(s));
		assertTrue(openIds().contains(s));

		List<Map<String, Object>> noti = jdbc.queryForList(
				"select title, body from notifications where user_id = ? and type = 'ASSIGNMENT_CANCELLED' and shipment_id = ?",
				cd.userId(), s);
		assertEquals(1, noti.size());
		assertEquals("배차가 취소되었습니다", noti.get(0).get("title"));
		assertEquals("[" + title(s) + "] 배차가 취소되었습니다. 사유: 다른 기사님으로 바꿉니다", noti.get(0).get("body"));
	}

	@Test
	void 회사가_선정으로_확정된_배차를_취소하면_지원서도_CANCELLED_기사_알림() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long a = app(s, d1.driverId(), "PENDING");
		long id = reviewService.select(admin, a, null).shipmentAssignmentId();
		flushClear();
		decisionService.accept(d1.userId(), id);
		flushClear();

		decisionService.cancelByCompany(admin, s, id, "일정이 바뀌었습니다");
		flushClear();

		assertEquals("CANCELLED", assignmentCol(id, "status"));
		assertEquals("CANCELLED", appCol(a, "status"));
		assertNotNull(appCol(a, "cancelled_at"));
		assertEquals("REQUESTED", shipmentStatus(s));
		assertEquals("SHIPMENT:ASSIGNED>REQUESTED", history(s).get(history(s).size() - 1));
		List<String> bodies = notifications(d1.userId(), "ASSIGNMENT_CANCELLED", s);
		assertEquals(1, bodies.size());
		assertTrue(bodies.get(0).contains("사유: 일정이 바뀌었습니다"), bodies.get(0));
	}

	@Test
	void 회사_취소_권한_없는_요청_404_먼저_외부인_403_REQUESTER_403_그_다음_사유_400() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long other = shipment(now().plusDays(4), "REQUESTED");
		long id = assignment(s, cd, AssignmentStatus.ACCEPTED);

		assertError(HttpStatus.NOT_FOUND, NOT_FOUND, () -> decisionService.cancelByCompany(dispatcher, other, id, "취소"));
		assertError(HttpStatus.NOT_FOUND, NOT_FOUND, () -> decisionService.cancelByCompany(hwaju, other, id, "취소"));
		assertError(HttpStatus.NOT_FOUND, NOT_FOUND,
				() -> decisionService.cancelByCompany(dispatcher, s, Long.MAX_VALUE, "취소"));
		assertError(HttpStatus.FORBIDDEN, OUTSIDER, () -> decisionService.cancelByCompany(hwaju, s, id, "취소"));
		assertError(HttpStatus.FORBIDDEN, OUTSIDER, () -> decisionService.cancelByCompany(d1.userId(), s, id, "취소"));
		assertError(HttpStatus.FORBIDDEN, ROLE_ONLY, () -> decisionService.cancelByCompany(requester, s, id, "취소"));
		assertError(HttpStatus.FORBIDDEN, ROLE_ONLY, () -> decisionService.cancelByCompany(cd.userId(), s, id, "취소"));
		assertError(HttpStatus.FORBIDDEN, ROLE_ONLY, () -> decisionService.cancelByCompany(requester, s, id, " "));
		for (String bad : new String[] { null, "", "   " }) {
			assertError(HttpStatus.BAD_REQUEST, REASON_REQUIRED,
					() -> decisionService.cancelByCompany(dispatcher, s, id, bad));
		}
		assertError(HttpStatus.BAD_REQUEST, REASON_TOO_LONG,
				() -> decisionService.cancelByCompany(dispatcher, s, id, "가".repeat(501)));
		assertUnchanged(s, id, "ACCEPTED");
	}

	@Test
	void 개인_요청은_보낸_사람만_회사_취소할_수_있다() {
		long s = personal(shipment(now().plusDays(3), "REQUESTED"), admin);
		long id = assignment(s, cd, AssignmentStatus.PENDING);

		assertError(HttpStatus.FORBIDDEN, OUTSIDER, () -> decisionService.cancelByCompany(dispatcher, s, id, "취소"));
		decisionService.cancelByCompany(admin, s, id, "필요 없어졌습니다");
		flushClear();
		assertEquals("CANCELLED", assignmentCol(id, "status"));
		assertEquals("REQUESTED", shipmentStatus(s));
	}

	@Test
	void 회사도_출발한_배차나_끝난_배차는_취소할_수_없다_409() {
		long departed = shipment(now().plusDays(3), "REQUESTED");
		long dep = assignment(departed, cd, AssignmentStatus.ACCEPTED);
		tripService.depart(cd.userId(), dep);
		long cancelled = shipment(now().plusDays(4), "REQUESTED");
		long can = assignment(cancelled, cd, AssignmentStatus.ACCEPTED);
		decisionService.cancelByCompany(dispatcher, cancelled, can, "첫 취소");
		flushClear();

		assertError(HttpStatus.CONFLICT, BEFORE_DEPARTURE,
				() -> decisionService.cancelByCompany(dispatcher, departed, dep, "취소"));
		assertError(HttpStatus.CONFLICT, BEFORE_DEPARTURE,
				() -> decisionService.cancelByCompany(dispatcher, cancelled, can, "두 번째 취소"));
		flushClear();
		assertEquals("DEPARTED", assignmentCol(dep, "status"));
		assertEquals("ASSIGNED", shipmentStatus(departed));
		assertEquals("첫 취소", assignmentCol(can, "cancellation_reason"));
	}

	// ===== 잠금 · 동시성 · HTTP (실제 커밋) =====

	/**
	 * 묶음 취소(기사 · 회사)는 기준 행(번호가 가장 작은 행)을 먼저 FOR UPDATE.
	 * 다른 연결로 기준 행을 FOR SHARE NOWAIT → 55P03 (기준 행은 취소 대상이 아니라서 서비스가 안 잠그면 통과해 버림)
	 */
	@Test
	@Transactional(propagation = Propagation.NOT_SUPPORTED)
	void 묶음_취소_중에는_기준_행이_잠긴다() {
		UUID g = UUID.randomUUID();
		long rowA = grouped(shipment(now().plusDays(3), "REQUESTED"), g);
		long rowB = grouped(shipment(now().plusDays(3), "REQUESTED"), g);
		try {
			for (boolean byDriver : new boolean[] { true, false }) {
				new TransactionTemplate(txManager).executeWithoutResult(tx -> {
					long id = assignment(rowB, cd, AssignmentStatus.ACCEPTED);
					if (byDriver) {
						decisionService.cancelByDriver(cd.userId(), id, "사정이 생겼습니다");
					} else {
						decisionService.cancelByCompany(dispatcher, rowB, id, "기사 변경");
					}
					em.flush();
					assertAnchorLocked(rowA);
					tx.setRollbackOnly();
				});
				assertEquals("REQUESTED", shipmentStatus(rowB)); // 되돌려짐
			}
		} finally {
			cleanUp(List.of(rowA, rowB));
		}
	}

	/** 같은 ACCEPTED 배차에 회사 취소 · 기사 출발이 동시에 → 배차 행 잠금으로 차례가 정해지고 하나만 됨 */
	@Test
	@Transactional(propagation = Propagation.NOT_SUPPORTED)
	void 같은_배차에_회사_취소와_기사_출발이_동시에_오면_하나만_된다() throws Exception {
		long s = shipment(now().plusDays(3), "REQUESTED");
		var pool = Executors.newFixedThreadPool(2);
		try {
			long id = new TransactionTemplate(txManager).execute(tx -> assignment(s, cd, AssignmentStatus.ACCEPTED));
			CountDownLatch start = new CountDownLatch(1);
			Future<AssignmentResponse> cancel = pool.submit(() -> {
				start.await();
				return decisionService.cancelByCompany(dispatcher, s, id, "동시에 취소");
			});
			Future<AssignmentResponse> depart = pool.submit(() -> {
				start.await();
				return tripService.depart(cd.userId(), id);
			});
			start.countDown();
			Object cancelResult = outcome(cancel);
			Object departResult = outcome(depart);

			boolean cancelWon = cancelResult instanceof AssignmentResponse;
			boolean departWon = departResult instanceof AssignmentResponse;
			assertTrue(cancelWon ^ departWon, cancelResult + " / " + departResult);
			assertTrue((cancelWon ? departResult : cancelResult) instanceof BusinessException,
					String.valueOf(cancelWon ? departResult : cancelResult));
			assertEquals(cancelWon ? "CANCELLED" : "DEPARTED", assignmentCol(id, "status"));
			assertEquals(cancelWon ? "REQUESTED" : "ASSIGNED", shipmentStatus(s));
			assertEquals(1, jdbc.queryForObject("""
					select count(*) from shipment_status_histories
					where shipment_id = ? and target_type = 'ASSIGNMENT' and from_status = 'ACCEPTED'""", Integer.class, s));
		} finally {
			pool.shutdownNow();
			cleanUp(List.of(s));
		}
	}

	/** P3-6b: 기사 취소도 사유 필수 — 본문 없음 · 빈 사유 400, 500자 넘으면 400 (배차는 ACCEPTED 그대로), 사유를 쓰면 200 */
	@Test
	@Transactional(propagation = Propagation.NOT_SUPPORTED)
	void 기사_취소_경로는_본문이_없거나_빈_사유면_400_500자_넘으면_400_사유를_쓰면_취소() throws Exception {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long s2 = shipment(now().plusDays(4), "REQUESTED");
		try {
			long id = new TransactionTemplate(txManager).execute(tx -> assignment(s, cd, AssignmentStatus.ACCEPTED));
			long id2 = new TransactionTemplate(txManager).execute(tx -> assignment(s2, cd, AssignmentStatus.ACCEPTED));
			String token = login(cd.email());
			String before = shipmentStatus(s);

			Res noBody = post("/api/assignments/" + id + "/cancel", null, token);
			assertEquals(400, noBody.status(), noBody.body());
			assertEquals(REASON_REQUIRED, field(noBody.body(), "message"));

			Res blank = post("/api/assignments/" + id + "/cancel", "{\"reason\":\"   \"}", token);
			assertEquals(400, blank.status(), blank.body());
			assertEquals(REASON_REQUIRED, field(blank.body(), "message"));

			Res tooLong = post("/api/assignments/" + id2 + "/cancel",
					"{\"reason\":\"" + "가".repeat(501) + "\"}", token);
			assertEquals(400, tooLong.status(), tooLong.body());
			assertEquals(REASON_TOO_LONG, field(tooLong.body(), "message"));
			assertEquals("ACCEPTED", assignmentCol(id, "status"));
			assertEquals("ACCEPTED", assignmentCol(id2, "status"));
			assertEquals(before, shipmentStatus(s));

			Res r = post("/api/assignments/" + id + "/cancel", "{\"reason\":\"  차량 고장  \"}", token);
			assertEquals(200, r.status(), r.body());
			assertEquals("CANCELLED", assignmentCol(id, "status"));
			assertEquals("차량 고장", assignmentCol(id, "cancellation_reason"));
			assertEquals("REQUESTED", shipmentStatus(s));
		} finally {
			cleanUp(List.of(s, s2));
		}
	}

	// ===== helpers =====

	private record DriverRef(long userId, long driverId, String name, String email) {
	}

	private record CompanyDriver(long userId, long driverId, String name, String email, long memberId,
			long vehicleId) {
	}

	private static LocalDateTime now() {
		return LocalDateTime.now(SEOUL).truncatedTo(ChronoUnit.MINUTES);
	}

	private void flushClear() {
		em.flush();
		em.clear();
	}

	private static void assertError(HttpStatus status, String message, Executable call) {
		BusinessException e = assertThrows(BusinessException.class, call);
		assertEquals(status, e.getStatus(), e.getMessage());
		assertEquals(message, e.getMessage());
	}

	/** 실패한 취소 뒤: 배차 상태 그대로, 끝난 시각 · 사유 없음, 요청 ASSIGNED, 취소 이력 · 알림 없음 */
	private void assertUnchanged(long shipmentId, long assignmentId, String status) {
		flushClear();
		assertEquals(status, assignmentCol(assignmentId, "status"));
		assertNull(assignmentCol(assignmentId, "ended_at"));
		assertNull(assignmentCol(assignmentId, "cancellation_reason"));
		assertEquals("ASSIGNED", shipmentStatus(shipmentId));
		assertFalse(history(shipmentId).contains("SHIPMENT:ASSIGNED>REQUESTED"), history(shipmentId).toString());
		assertEquals(0, jdbc.queryForObject(
				"select count(*) from notifications where shipment_id = ? and type = 'ASSIGNMENT_CANCELLED'",
				Integer.class, shipmentId));
	}

	private void assertAnchorLocked(long anchorId) {
		try (var other = Ver18Database.get().getPostgresDatabase().getConnection();
				var st = other.createStatement()) {
			other.setAutoCommit(false);
			SQLException e = assertThrows(SQLException.class,
					() -> st.execute("select 1 from shipments where shipment_id = " + anchorId + " for share nowait"));
			assertEquals("55P03", e.getSQLState()); // lock_not_available
			other.rollback();
		} catch (SQLException e) {
			throw new IllegalStateException(e);
		}
	}

	private static Object outcome(Future<AssignmentResponse> f) throws InterruptedException {
		try {
			return f.get(20, TimeUnit.SECONDS);
		} catch (ExecutionException e) {
			return e.getCause();
		} catch (java.util.concurrent.TimeoutException e) {
			throw new AssertionError("시간 초과", e);
		}
	}

	/** 준비용 배차 (회사 소속 기사 cd + 회사 차, 지원서 없음, 배정한 사람 dispatcher) */
	private long assignment(long shipmentId, CompanyDriver d, AssignmentStatus initial) {
		return TestAssignments.create(em, assignmentCreator, shipmentId, d.driverId(), d.vehicleId(), null, dispatcher,
				initial);
	}

	private List<Long> openIds() {
		return acceptService.getOpenList("latest", 1, 50).getContent().stream()
				.map(i -> i.item().shipment().shipmentId()).toList();
	}

	private String assignmentCol(long assignmentId, String column) {
		return jdbc.queryForObject(
				"select " + column + "::text from shipment_assignments where shipment_assignment_id = ?", String.class,
				assignmentId);
	}

	private String appCol(long applicationId, String column) {
		return jdbc.queryForObject(
				"select " + column + "::text from shipment_applications where shipment_application_id = ?",
				String.class, applicationId);
	}

	private String shipmentStatus(long shipmentId) {
		return jdbc.queryForObject("select status from shipments where shipment_id = ?", String.class, shipmentId);
	}

	private String title(long shipmentId) {
		return jdbc.queryForObject("select title from shipments where shipment_id = ?", String.class, shipmentId);
	}

	/** "SHIPMENT:REQUESTED>ASSIGNED" 처럼 기록 순서대로 (처음 생성 = from 없음 → "-") */
	private List<String> history(long shipmentId) {
		return jdbc.queryForList("""
				select target_type || ':' || coalesce(from_status, '-') || '>' || to_status
				from shipment_status_histories where shipment_id = ? order by history_id""", String.class, shipmentId);
	}

	private List<String> notifications(long userId, String type, long shipmentId) {
		return jdbc.queryForList("""
				select body from notifications where user_id = ? and type = ? and shipment_id = ?
				order by notification_id""", String.class, userId, type, shipmentId);
	}

	/** DB 규칙에 맞춘 지원서 한 행 (차 미지정): WITHDRAWN 은 철회 시각 */
	private long app(long shipmentId, long driverId, String status) {
		LocalDateTime appliedAt = now().minusHours(1);
		return jdbc.queryForObject("""
				insert into shipment_applications (shipment_id, driver_id, status, applied_at, withdrawn_at)
				values (?, ?, ?, ?, ?) returning shipment_application_id""", Long.class, shipmentId, driverId, status,
				appliedAt, "WITHDRAWN".equals(status) ? appliedAt.plusMinutes(10) : null);
	}

	/** 선정까지 끝난 지원서 (차량 지정 + 검토자 dispatcher) — 선정 API 로 못 만드는 상황(상차 시각 지남)용 */
	private long selectedApp(long shipmentId, long driverId, long vehicleId) {
		return jdbc.queryForObject("""
				insert into shipment_applications (shipment_id, driver_id, vehicle_id, status, applied_at,
				                                   reviewed_by_user_id, reviewed_at)
				values (?, ?, ?, 'SELECTED', ?, ?, ?) returning shipment_application_id""", Long.class, shipmentId,
				driverId, vehicleId, now().minusHours(3), dispatcher, now().minusHours(2));
	}

	/** 소속 없는 기사 (비밀번호는 choi 와 같음 → login 가능) */
	private DriverRef driver() {
		int n = SEQ.incrementAndGet();
		String name = String.format("취소기사%05d", n);
		String email = "p36a-" + n + "-" + UUID.randomUUID() + "@test.com";
		Long userId = jdbc.queryForObject("""
				insert into users (email, password_hash, name, phone, phone_verified_at, is_driver, terms_agreed_at, terms_version,
				                   privacy_agreed_at, privacy_version, created_at)
				select ?, password_hash, ?, phone, phone_verified_at, true, terms_agreed_at, terms_version, privacy_agreed_at, privacy_version, localtimestamp
				from users where email = 'choi@test.com'
				returning user_id""", Long.class, email, name);
		Long driverId = jdbc.queryForObject("""
				insert into drivers (user_id, main_location, license_number, license_expiry_date, freight_certificate_number,
				                     operates_independently, verification_status, verified_at, is_drivable, created_at)
				values (?, '경기', ?, ?, ?, false, 'APPROVED', localtimestamp, true, localtimestamp)
				returning driver_id""", Long.class, userId, "P36A-LIC-" + n + "-" + userId,
				LocalDate.now(SEOUL).plusYears(3), "P36A-CERT-" + n + "-" + userId);
		return new DriverRef(userId, driverId, name, email);
	}

	private long ownVehicle(DriverRef owner) {
		return jdbc.queryForObject("""
				insert into vehicles (owner_type, owner_user_id, plate_number, vehicle_type, tonnage, has_lift,
				                      verification_status, verified_at, status, created_at)
				values ('USER', ?, ?, 'CARGO', ?, false, 'APPROVED', localtimestamp, 'AVAILABLE', localtimestamp)
				returning vehicle_id""", Long.class, owner.userId(), "P36A차" + SEQ.incrementAndGet(), FIVE);
	}

	/** 이 회사 DRIVER 소속 기사(직영) + 회사 명의 5톤 차를 그 기사에게 배정 */
	private CompanyDriver companyDriver(long companyId) {
		DriverRef d = driver();
		Long memberId = jdbc.queryForObject("""
				insert into company_members (user_id, company_id, affiliation_type, status, requested_at, approved_at, joined_at)
				values (?, ?, 'DIRECT', 'ACTIVE', localtimestamp, localtimestamp, localtimestamp)
				returning company_member_id""", Long.class, d.userId(), companyId);
		jdbc.update("insert into company_member_roles (company_member_id, role) values (?, 'DRIVER')", memberId);
		Long v = jdbc.queryForObject("""
				insert into vehicles (owner_type, owner_company_id, plate_number, vehicle_type, tonnage, has_lift,
				                      verification_status, verified_at, status, created_at)
				values ('COMPANY', ?, ?, 'CARGO', ?, false, 'APPROVED', localtimestamp, 'AVAILABLE', localtimestamp)
				returning vehicle_id""", Long.class, companyId, "P36A회사차" + SEQ.incrementAndGet(), FIVE);
		jdbc.update("""
				insert into vehicle_assignments (vehicle_id, driver_id, company_member_id, assigned_at)
				values (?, ?, ?, localtimestamp)""", v, d.driverId(), memberId);
		return new CompanyDriver(d.userId(), d.driverId(), d.name(), d.email(), memberId, v);
	}

	/** 이 회사의 ACTIVE 담당자 한 명 (역할 하나) → user_id */
	private long member(long companyId, String role) {
		int n = SEQ.incrementAndGet();
		Long userId = jdbc.queryForObject("""
				insert into users (email, password_hash, name, phone, phone_verified_at, is_requester, terms_agreed_at, terms_version,
				                   privacy_agreed_at, privacy_version, created_at)
				select ?, password_hash, ?, phone, phone_verified_at, true, terms_agreed_at, terms_version, privacy_agreed_at, privacy_version, localtimestamp
				from users where email = 'hwaju@test.com'
				returning user_id""", Long.class, "p36a-m" + n + "-" + UUID.randomUUID() + "@test.com", "담당자" + n);
		Long memberId = jdbc.queryForObject("""
				insert into company_members (user_id, company_id, status, requested_at, approved_at, joined_at)
				values (?, ?, 'ACTIVE', localtimestamp, localtimestamp, localtimestamp)
				returning company_member_id""", Long.class, userId, companyId);
		jdbc.update("insert into company_member_roles (company_member_id, role) values (?, ?)", memberId, role);
		return userId;
	}

	/** 시드① 행을 복사해 이 회사 요청으로 (보낸 사람 = admin, CARGO 5톤). requested_at = 상차 하루 전 */
	private long shipment(LocalDateTime pickupAt, String status) {
		String cols = String.join(", ", jdbc.queryForList("""
				select column_name from information_schema.columns
				where table_name = 'shipments' and column_name <> 'shipment_id' order by ordinal_position""",
				String.class));
		Long id = jdbc.queryForObject("insert into shipments (" + cols + ") select " + cols
				+ " from shipments where title like '[시드①]%' returning shipment_id", Long.class);
		LocalDateTime requestedAt = pickupAt.minusDays(1);
		jdbc.update("""
				update shipments set title = ?, status = ?, pickup_at = ?, requested_at = ?, excluded_cargo_confirmed_at = ?,
				       updated_at = null, delivery_at = null, delivery_due_at = null, group_id = null,
				       required_vehicle_type = 'CARGO', required_tonnage = 5.00, requires_lift = false,
				       request_type = 'COMPANY', sender_company_id = ?, sender_user_id = ?, created_by_user_id = ?
				where shipment_id = ?""", "[P36A] " + id, status, pickupAt, requestedAt, requestedAt, company, admin,
				admin, id);
		return id;
	}

	/** 개인 요청으로 바꿈 (보낸 사람 = owner, 회사 없음) */
	private long personal(long shipmentId, long owner) {
		jdbc.update("""
				update shipments set request_type = 'PERSONAL', sender_company_id = null, sender_user_id = ?,
				       created_by_user_id = ? where shipment_id = ?""", owner, owner, shipmentId);
		return shipmentId;
	}

	private long grouped(long shipmentId, UUID groupId) {
		jdbc.update("update shipments set group_id = ? where shipment_id = ?", groupId, shipmentId);
		return shipmentId;
	}

	/** 커밋하는 테스트의 뒷정리: 요청에 걸린 것 → 요청 → setUp 이 커밋한 회사 · 담당자 · 기사 · 차량 · 회원 */
	private void cleanUp(List<Long> shipmentIds) {
		for (long s : shipmentIds) {
			jdbc.update("delete from notifications where shipment_id = ?", s);
			jdbc.update("delete from shipment_status_histories where shipment_id = ?", s);
			jdbc.update("""
					delete from shipment_stop_executions where shipment_assignment_id in
					  (select shipment_assignment_id from shipment_assignments where shipment_id = ?)""", s);
			jdbc.update("delete from shipment_assignments where shipment_id = ?", s);
			jdbc.update("delete from shipment_applications where shipment_id = ?", s);
			jdbc.update("delete from shipments where shipment_id = ?", s);
		}
		jdbc.update("""
				delete from vehicle_assignments where vehicle_id in
				  (select vehicle_id from vehicles where owner_company_id = ?)""", company);
		jdbc.update("delete from vehicles where owner_company_id = ? or owner_user_id = ?", company, d1.userId());
		List<Long> users = jdbc.queryForList("select user_id from company_members where company_id = ?", Long.class,
				company);
		jdbc.update("""
				delete from company_member_roles where company_member_id in
				  (select company_member_id from company_members where company_id = ?)""", company);
		jdbc.update("delete from company_members where company_id = ?", company);
		jdbc.update("delete from companies where company_id = ?", company);
		for (long u : users) {
			jdbc.update("delete from drivers where user_id = ?", u);
			jdbc.update("delete from users where user_id = ?", u);
		}
		jdbc.update("delete from drivers where user_id = ?", d1.userId());
		jdbc.update("delete from users where user_id = ?", d1.userId());
	}
}
