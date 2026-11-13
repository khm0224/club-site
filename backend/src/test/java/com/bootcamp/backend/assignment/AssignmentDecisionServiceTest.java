package com.bootcamp.backend.assignment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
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
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import com.bootcamp.backend.assignment.dto.ApplyRequest;
import com.bootcamp.backend.assignment.dto.AssignmentResponse;
import com.bootcamp.backend.assignment.dto.MyApplicationItem;
import com.bootcamp.backend.assignment.dto.OpenShipmentDetail;
import com.bootcamp.backend.assignment.dto.PendingAssignmentItem;
import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentApplicationStatus;
import com.bootcamp.backend.assignment.service.AcceptService;
import com.bootcamp.backend.assignment.service.ApplicationReviewService;
import com.bootcamp.backend.assignment.service.ApplicationService;
import com.bootcamp.backend.assignment.service.AssignmentCreator;
import com.bootcamp.backend.assignment.service.AssignmentDecisionService;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.support.TestAssignments;
import com.bootcamp.backend.support.Ver18Database;
import com.bootcamp.backend.support.Ver18SpringTest;

import jakarta.persistence.EntityManager;

/**
 * P3-5a 기사의 배차 수락 · 거절 · 수락 대기 목록 + 지원서 화면의 배차 칸.
 * 트랜잭션 안에서 SQL 로 기사 · 차량 · 요청을 만들고 끝나면 되돌림 (ApplicationReviewServiceTest 와 같은 방식).
 * 요청은 시드① 복사본 = 이화주물산 회사 요청 (보낸 사람 hwaju). 동시성 · 잠금 테스트만 실제 커밋 후 finally 에서 지움.
 */
@Transactional
class AssignmentDecisionServiceTest extends Ver18SpringTest {

	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	private static final BigDecimal FIVE = new BigDecimal("5.00");
	private static final AtomicInteger SEQ = new AtomicInteger();

	private static final String NOT_FOUND = "배차를 찾을 수 없습니다.";
	private static final String NOT_PENDING_ACCEPT = "수락 대기 중인 배차만 수락할 수 있습니다.";
	private static final String NOT_PENDING_REJECT = "수락 대기 중인 배차만 거절할 수 있습니다.";
	private static final String DEADLINE_PASSED = "수락 기한이 지났습니다.";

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
	AcceptService acceptService;
	@Autowired
	AssignmentCreator assignmentCreator;
	@Autowired
	PlatformTransactionManager txManager;

	private long hwaju;
	private DriverRef d1;
	private long v1;

	@BeforeEach
	void setUp() {
		hwaju = jdbc.queryForObject("select user_id from users where email = 'hwaju@test.com'", Long.class);
		d1 = driver(LocalDate.now(SEOUL).plusYears(3));
		v1 = vehicle(d1);
	}

	// ===== 수락 =====

	@Test
	void 선정_배차를_수락하면_ACCEPTED_요청은_ASSIGNED_그대로_이력_화주_알림() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long a = app(s, d1, "PENDING");
		long id = reviewService.select(hwaju, a, null).shipmentAssignmentId();
		flushClear();

		AssignmentResponse r = decisionService.accept(d1.userId(), id);
		flushClear();

		assertEquals(AssignmentStatus.ACCEPTED, r.assignmentStatus());
		assertEquals(id, r.shipmentAssignmentId());
		assertEquals("ACCEPTED", assignmentCol(id, "status"));
		assertNotNull(assignmentCol(id, "accepted_at"));
		assertEquals("ASSIGNED", shipmentStatus(s));
		assertEquals("SELECTED", appStatus(a));
		assertEquals(List.of("SHIPMENT:REQUESTED>ASSIGNED", "ASSIGNMENT:->PENDING", "ASSIGNMENT:PENDING>ACCEPTED"),
				history(s));
		List<String> bodies = senderNotifications(s);
		assertEquals(1, bodies.size());
		assertTrue(bodies.get(0).contains(d1.name() + " 기사님이"), bodies.get(0));
		assertTrue(bodies.get(0).contains("배차를 수락했습니다"), bodies.get(0));
	}

	@Test
	void 남의_배차나_없는_배차는_404() {
		DriverRef other = driver(LocalDate.now(SEOUL).plusYears(3));
		long id = direct(shipment(now().plusDays(3), "REQUESTED"), d1, v1, AssignmentStatus.PENDING);

		for (BusinessException e : List.of(
				assertThrows(BusinessException.class, () -> decisionService.accept(other.userId(), id)),
				assertThrows(BusinessException.class, () -> decisionService.reject(other.userId(), id, "사유")),
				assertThrows(BusinessException.class, () -> decisionService.accept(d1.userId(), Long.MAX_VALUE)),
				assertThrows(BusinessException.class,
						() -> decisionService.reject(d1.userId(), Long.MAX_VALUE, "사유")))) {
			assertEquals(HttpStatus.NOT_FOUND, e.getStatus());
			assertEquals(NOT_FOUND, e.getMessage());
		}
		flushClear();
		assertEquals("PENDING", assignmentCol(id, "status"));
	}

	@Test
	void 수락_대기가_아니면_수락_거절_409() {
		long id = direct(shipment(now().plusDays(3), "REQUESTED"), d1, v1, AssignmentStatus.ACCEPTED);

		BusinessException accept = assertThrows(BusinessException.class, () -> decisionService.accept(d1.userId(), id));
		assertEquals(HttpStatus.CONFLICT, accept.getStatus());
		assertEquals(NOT_PENDING_ACCEPT, accept.getMessage());
		BusinessException reject = assertThrows(BusinessException.class,
				() -> decisionService.reject(d1.userId(), id, "사유"));
		assertEquals(HttpStatus.CONFLICT, reject.getStatus());
		assertEquals(NOT_PENDING_REJECT, reject.getMessage());
	}

	/** 10번 #16: 기한은 상차 시각보다 늦지 않으므로 상차가 지났으면 늘 기한도 지남 → 409 (스케줄러가 닫음) */
	@Test
	void 상차_시각이_지났으면_수락_409_수락_기한_지남_배차는_PENDING_그대로() {
		long s = shipment(now().minusHours(1), "REQUESTED");
		long id = direct(s, d1, v1, AssignmentStatus.PENDING);

		BusinessException e = assertThrows(BusinessException.class, () -> decisionService.accept(d1.userId(), id));
		assertEquals(HttpStatus.CONFLICT, e.getStatus());
		assertEquals(DEADLINE_PASSED, e.getMessage());
		assertStillPending(s, id);
	}

	@Test
	void 수락_기한이_지나면_수락_거절_모두_409_기한_전이면_수락된다() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long id = direct(s, d1, v1, AssignmentStatus.PENDING);
		flushClear();
		jdbc.update("update shipment_assignments set assigned_at = ? where shipment_assignment_id = ?",
				now().minusHours(3), id); // 기한 = 배차 + 2시간 = 1시간 전

		BusinessException accept = assertThrows(BusinessException.class, () -> decisionService.accept(d1.userId(), id));
		assertEquals(HttpStatus.CONFLICT, accept.getStatus());
		assertEquals(DEADLINE_PASSED, accept.getMessage());
		BusinessException reject = assertThrows(BusinessException.class,
				() -> decisionService.reject(d1.userId(), id, "사유"));
		assertEquals(HttpStatus.CONFLICT, reject.getStatus());
		assertEquals(DEADLINE_PASSED, reject.getMessage());
		assertStillPending(s, id);

		long s2 = shipment(now().plusDays(5), "REQUESTED");
		long id2 = direct(s2, d1, v1, AssignmentStatus.PENDING);
		flushClear();
		jdbc.update("update shipment_assignments set assigned_at = ? where shipment_assignment_id = ?",
				now().minusHours(1), id2); // 기한 = 1시간 뒤
		assertEquals(AssignmentStatus.ACCEPTED, decisionService.accept(d1.userId(), id2).assignmentStatus());
	}

	@Test
	void 면허가_만료됐으면_수락_400_배차는_PENDING_그대로() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long id = direct(s, d1, v1, AssignmentStatus.PENDING);
		flushClear(); // 준비에서 읽은 기사 엔티티를 비움 (실제 요청은 빈 영속성 컨텍스트에서 시작)
		jdbc.update("update drivers set license_expiry_date = ? where driver_id = ?",
				LocalDate.now(SEOUL).minusDays(1), d1.driverId());

		BusinessException e = assertThrows(BusinessException.class, () -> decisionService.accept(d1.userId(), id));
		assertEquals(HttpStatus.BAD_REQUEST, e.getStatus());
		assertEquals("면허 유효기간이 지났습니다. 면허 정보를 갱신해 주세요.", e.getMessage());
		assertStillPending(s, id);
	}

	// ===== 거절 =====

	@Test
	void 거절_사유는_필수_앞뒤_공백_제거_500자까지() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long id = direct(s, d1, v1, AssignmentStatus.PENDING);

		for (String bad : new String[] { null, "", "   " }) {
			BusinessException e = assertThrows(BusinessException.class,
					() -> decisionService.reject(d1.userId(), id, bad));
			assertEquals(HttpStatus.BAD_REQUEST, e.getStatus());
			assertEquals("거절 사유를 입력해 주세요.", e.getMessage());
		}
		BusinessException tooLong = assertThrows(BusinessException.class,
				() -> decisionService.reject(d1.userId(), id, "가".repeat(501)));
		assertEquals(HttpStatus.BAD_REQUEST, tooLong.getStatus());
		assertEquals("거절 사유는 500자까지 쓸 수 있습니다.", tooLong.getMessage());
		flushClear();
		assertEquals("PENDING", assignmentCol(id, "status"));

		AssignmentResponse r = decisionService.reject(d1.userId(), id, "  " + "가".repeat(500) + "  ");
		assertEquals(AssignmentStatus.REJECTED, r.assignmentStatus());
		assertEquals("가".repeat(500), r.cancellationReason());
	}

	@Test
	void 선정_배차를_거절하면_지원서_CANCELLED_요청_REQUESTED_다시_공개되고_다시_지원할_수_있다() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long a = app(s, d1, "PENDING");
		long id = reviewService.select(hwaju, a, null).shipmentAssignmentId();
		flushClear();
		assertFalse(openIds().contains(s));

		AssignmentResponse r = decisionService.reject(d1.userId(), id, "  일정이 맞지 않습니다  ");
		flushClear();

		assertEquals(AssignmentStatus.REJECTED, r.assignmentStatus());
		assertEquals("REJECTED", assignmentCol(id, "status"));
		assertNotNull(assignmentCol(id, "ended_at"));
		assertEquals("일정이 맞지 않습니다", assignmentCol(id, "cancellation_reason"));
		assertEquals("CANCELLED", appStatus(a));
		assertNotNull(jdbc.queryForObject(
				"select cancelled_at from shipment_applications where shipment_application_id = ?",
				LocalDateTime.class, a));
		assertEquals("REQUESTED", shipmentStatus(s));
		assertEquals(List.of("SHIPMENT:REQUESTED>ASSIGNED", "ASSIGNMENT:->PENDING", "ASSIGNMENT:PENDING>REJECTED",
				"SHIPMENT:ASSIGNED>REQUESTED"), history(s));
		assertEquals("일정이 맞지 않습니다", jdbc.queryForObject("""
				select reason from shipment_status_histories
				where shipment_id = ? and target_type = 'SHIPMENT' and to_status = 'REQUESTED' and from_status = 'ASSIGNED'""",
				String.class, s));

		List<String> bodies = senderNotifications(s);
		assertEquals(1, bodies.size());
		assertTrue(bodies.get(0).contains("배차를 거절했습니다"), bodies.get(0));
		assertTrue(bodies.get(0).contains("일정이 맞지 않습니다"), bodies.get(0));
		assertTrue(bodies.get(0).contains("다시 공개되어 새 지원을 받습니다"), bodies.get(0));

		assertTrue(openIds().contains(s));
		var again = applicationService.apply(d1.userId(), s, new ApplyRequest(null, null));
		assertEquals(ShipmentApplicationStatus.PENDING, again.status());
	}

	/** 10번 #16: 상차가 지났으면 수락 기한도 지남 → 거절도 409 (자동 만료가 닫고 화주에게 알림, AssignmentExpiryServiceTest) */
	@Test
	void 상차_시각이_지난_뒤_거절하면_409_수락_기한_지남_배차는_PENDING_그대로() {
		long s = shipment(now().minusHours(1), "REQUESTED");
		long a = selectedApp(s, d1, v1);
		long id = TestAssignments.create(em, assignmentCreator, s, d1.driverId(), v1, a, hwaju,
				AssignmentStatus.PENDING);

		BusinessException e = assertThrows(BusinessException.class,
				() -> decisionService.reject(d1.userId(), id, "차량 고장"));
		assertEquals(HttpStatus.CONFLICT, e.getStatus());
		assertEquals(DEADLINE_PASSED, e.getMessage());
		assertStillPending(s, id);
		assertEquals("SELECTED", appStatus(a));
	}

	@Test
	void 묶음_행의_배차를_거절하면_그_행이_다시_열린다() {
		UUID g = UUID.randomUUID();
		long rowA = grouped(shipment(now().plusDays(3), "REQUESTED"), g);
		long rowB = grouped(shipment(now().plusDays(3), "REQUESTED"), g);
		long id = direct(rowB, d1, v1, AssignmentStatus.PENDING);
		flushClear();
		assertEquals(1, groupRemaining(rowA));

		decisionService.reject(d1.userId(), id, "사정이 생겼습니다");
		flushClear();

		assertEquals("REQUESTED", shipmentStatus(rowB));
		assertEquals("REQUESTED", shipmentStatus(rowA));
		assertEquals(2, groupRemaining(rowA));
	}

	/**
	 * 묶음 거절은 기준 행(번호가 가장 작은 행)을 먼저 FOR UPDATE.
	 * 다른 연결로 기준 행을 FOR SHARE NOWAIT → 55P03. (기준 행은 거절 대상이 아니라서 서비스가 잠그지 않으면 통과해 버림)
	 */
	@Test
	@Transactional(propagation = Propagation.NOT_SUPPORTED)
	void 묶음_거절_중에는_기준_행이_잠긴다() {
		UUID g = UUID.randomUUID();
		long rowA = grouped(shipment(now().plusDays(3), "REQUESTED"), g);
		long rowB = grouped(shipment(now().plusDays(3), "REQUESTED"), g);
		try {
			new TransactionTemplate(txManager).executeWithoutResult(tx -> {
				long id = direct(rowB, d1, v1, AssignmentStatus.PENDING);
				decisionService.reject(d1.userId(), id, "사정이 생겼습니다");
				em.flush();
				try (var other = Ver18Database.get().getPostgresDatabase().getConnection();
						var st = other.createStatement()) {
					other.setAutoCommit(false);
					SQLException e = assertThrows(SQLException.class,
							() -> st.execute("select 1 from shipments where shipment_id = " + rowA + " for share nowait"));
					assertEquals("55P03", e.getSQLState()); // lock_not_available
					other.rollback();
				} catch (SQLException e) {
					throw new IllegalStateException(e);
				}
				tx.setRollbackOnly();
			});
			assertEquals("REQUESTED", shipmentStatus(rowB)); // 되돌려짐
		} finally {
			cleanUp(List.of(rowA, rowB));
		}
	}

	/** 같은 배차에 수락 · 거절이 동시에 → 요청 행 잠금으로 차례가 정해지고, 늦은 쪽은 잠근 뒤 다시 본 상태로 409 */
	@Test
	@Transactional(propagation = Propagation.NOT_SUPPORTED)
	void 같은_배차에_수락과_거절이_동시에_오면_하나만_된다() throws Exception {
		long s = shipment(now().plusDays(3), "REQUESTED");
		var pool = Executors.newFixedThreadPool(2);
		try {
			long id = new TransactionTemplate(txManager)
					.execute(tx -> direct(s, d1, v1, AssignmentStatus.PENDING));
			CountDownLatch start = new CountDownLatch(1);
			Future<AssignmentResponse> accept = pool.submit(() -> {
				start.await();
				return decisionService.accept(d1.userId(), id);
			});
			Future<AssignmentResponse> reject = pool.submit(() -> {
				start.await();
				return decisionService.reject(d1.userId(), id, "동시에 거절");
			});
			start.countDown();
			Object acceptResult = outcome(accept);
			Object rejectResult = outcome(reject);

			boolean acceptWon = acceptResult instanceof AssignmentResponse;
			boolean rejectWon = rejectResult instanceof AssignmentResponse;
			assertTrue(acceptWon ^ rejectWon, acceptResult + " / " + rejectResult);
			BusinessException lost = (BusinessException) (acceptWon ? rejectResult : acceptResult);
			assertEquals(HttpStatus.CONFLICT, lost.getStatus());
			assertEquals(acceptWon ? "ACCEPTED" : "REJECTED", assignmentCol(id, "status"));
			assertEquals(acceptWon ? "ASSIGNED" : "REQUESTED", shipmentStatus(s));
			assertEquals(1, jdbc.queryForObject("""
					select count(*) from shipment_status_histories
					where shipment_id = ? and target_type = 'ASSIGNMENT' and from_status = 'PENDING'""", Integer.class, s));
		} finally {
			pool.shutdownNow();
			cleanUp(List.of(s));
		}
	}

	// ===== 수락 대기 목록 =====

	@Test
	void 수락_대기_목록은_내_PENDING_만_배정_오래된_순_출처와_함께() {
		DriverRef other = driver(LocalDate.now(SEOUL).plusYears(3));
		long otherCar = vehicle(other);
		long s1 = shipment(now().plusDays(3), "REQUESTED");
		long s2 = shipment(now().plusDays(5), "REQUESTED");
		long s3 = shipment(now().plusDays(7), "REQUESTED");
		long s4 = shipment(now().plusDays(9), "REQUESTED");
		long fromApp = reviewService.select(hwaju, app(s1, d1, "PENDING"), null).shipmentAssignmentId();
		flushClear();
		long fromCompany = direct(s2, d1, v1, AssignmentStatus.PENDING);
		direct(s3, d1, v1, AssignmentStatus.ACCEPTED);
		direct(s4, other, otherCar, AssignmentStatus.PENDING);
		flushClear();

		List<PendingAssignmentItem> pending = decisionService.getPending(d1.userId());

		assertEquals(List.of(fromApp, fromCompany),
				pending.stream().map(p -> p.assignment().shipmentAssignmentId()).toList());
		assertEquals(List.of(PendingAssignmentItem.Source.APPLICATION, PendingAssignmentItem.Source.DIRECT),
				pending.stream().map(PendingAssignmentItem::source).toList());
		assertEquals(List.of(s1, s2), pending.stream().map(p -> p.assignment().shipment().shipmentId()).toList());
		assertTrue(pending.stream().allMatch(p -> p.assignment().assignmentStatus() == AssignmentStatus.PENDING));
	}

	// ===== 지원서 화면의 배차 칸 =====

	@Test
	void 상세_myApplication_과_내_지원_목록은_SELECTED_일_때만_배차_번호와_상태() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long a = app(s, d1, "PENDING");

		OpenShipmentDetail.MyApplication pendingView = acceptService.getOpenDetail(d1.userId(), s).myApplication();
		assertEquals(a, pendingView.shipmentApplicationId());
		assertNull(pendingView.shipmentAssignmentId());
		assertNull(pendingView.assignmentStatus());
		assertNull(myItem(a).shipmentAssignmentId());
		assertNull(myItem(a).assignmentStatus());

		long id = reviewService.select(hwaju, a, null).shipmentAssignmentId();
		flushClear();
		OpenShipmentDetail.MyApplication selected = acceptService.getOpenDetail(d1.userId(), s).myApplication();
		assertEquals(ShipmentApplicationStatus.SELECTED, selected.status());
		assertEquals(id, selected.shipmentAssignmentId());
		assertEquals(AssignmentStatus.PENDING, selected.assignmentStatus());
		assertEquals(id, myItem(a).shipmentAssignmentId());
		assertEquals(AssignmentStatus.PENDING, myItem(a).assignmentStatus());

		decisionService.accept(d1.userId(), id);
		flushClear();
		assertEquals(AssignmentStatus.ACCEPTED,
				acceptService.getOpenDetail(d1.userId(), s).myApplication().assignmentStatus());
		assertEquals(AssignmentStatus.ACCEPTED, myItem(a).assignmentStatus());

		// 거절된(CANCELLED) 지원서는 배차 칸이 비어 있음
		long s2 = shipment(now().plusDays(6), "REQUESTED");
		long a2 = app(s2, d1, "PENDING");
		long id2 = reviewService.select(hwaju, a2, null).shipmentAssignmentId();
		flushClear();
		decisionService.reject(d1.userId(), id2, "다른 일정");
		flushClear();
		assertEquals(ShipmentApplicationStatus.CANCELLED, myItem(a2).application().status());
		assertNull(myItem(a2).shipmentAssignmentId());
		assertNull(myItem(a2).assignmentStatus());
		assertNull(acceptService.getOpenDetail(d1.userId(), s2).myApplication());
	}

	// ===== helpers =====

	private record DriverRef(long userId, long driverId, String name) {
	}

	private static LocalDateTime now() {
		return LocalDateTime.now(SEOUL).truncatedTo(ChronoUnit.MINUTES);
	}

	private void flushClear() {
		em.flush();
		em.clear();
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

	/** 수락 실패 뒤: 배차 PENDING, 수락 이력 · 화주 알림 없음 */
	private void assertStillPending(long shipmentId, long assignmentId) {
		em.clear();
		assertEquals("PENDING", assignmentCol(assignmentId, "status"));
		assertNull(assignmentCol(assignmentId, "accepted_at"));
		assertEquals("ASSIGNED", shipmentStatus(shipmentId));
		assertEquals(List.of("SHIPMENT:REQUESTED>ASSIGNED", "ASSIGNMENT:->PENDING"), history(shipmentId));
		assertEquals(List.of(), senderNotifications(shipmentId));
	}

	private long direct(long shipmentId, DriverRef d, long vehicleId, AssignmentStatus initial) {
		return TestAssignments.create(em, assignmentCreator, shipmentId, d.driverId(), vehicleId, null, hwaju,
				initial);
	}

	private MyApplicationItem myItem(long applicationId) {
		return applicationService.getMine(d1.userId(), null, 1, 50).getContent().stream()
				.filter(i -> i.application().shipmentApplicationId() == applicationId).findFirst()
				.orElseThrow(() -> new AssertionError("내 지원 목록에 없음: " + applicationId));
	}

	private List<Long> openIds() {
		return acceptService.getOpenList("latest", 1, 50).getContent().stream()
				.map(i -> i.item().shipment().shipmentId()).toList();
	}

	private int groupRemaining(long representativeId) {
		return acceptService.getOpenList("latest", 1, 50).getContent().stream()
				.filter(i -> i.item().shipment().shipmentId() == representativeId).findFirst()
				.orElseThrow(() -> new AssertionError("목록에 없음: " + representativeId)).groupRemaining();
	}

	private String assignmentCol(long assignmentId, String column) {
		return jdbc.queryForObject(
				"select " + column + "::text from shipment_assignments where shipment_assignment_id = ?", String.class,
				assignmentId);
	}

	private String appStatus(long applicationId) {
		return jdbc.queryForObject("select status from shipment_applications where shipment_application_id = ?",
				String.class, applicationId);
	}

	private String shipmentStatus(long shipmentId) {
		return jdbc.queryForObject("select status from shipments where shipment_id = ?", String.class, shipmentId);
	}

	/** "SHIPMENT:REQUESTED>ASSIGNED" 처럼 기록 순서대로 (처음 생성 = from 없음 → "-") */
	private List<String> history(long shipmentId) {
		return jdbc.queryForList("""
				select target_type || ':' || coalesce(from_status, '-') || '>' || to_status
				from shipment_status_histories where shipment_id = ? order by history_id""", String.class, shipmentId);
	}

	/** 요청 보낸 사람(hwaju)이 받은 운송 상태 알림 본문 */
	private List<String> senderNotifications(long shipmentId) {
		return jdbc.queryForList("""
				select body from notifications
				where user_id = ? and type = 'SHIPMENT_STATUS_CHANGED' and shipment_id = ? order by notification_id""",
				String.class, hwaju, shipmentId);
	}

	private long app(long shipmentId, DriverRef d, String status) {
		return jdbc.queryForObject("""
				insert into shipment_applications (shipment_id, driver_id, status, applied_at)
				values (?, ?, ?, ?) returning shipment_application_id""", Long.class, shipmentId, d.driverId(), status,
				now().minusHours(1));
	}

	/** 선정까지 끝난 지원서 (차량 지정 + 검토자 hwaju) — 선정 API 로 못 만드는 상황(상차 시각 지남)용 */
	private long selectedApp(long shipmentId, DriverRef d, long vehicleId) {
		return jdbc.queryForObject("""
				insert into shipment_applications (shipment_id, driver_id, vehicle_id, status, applied_at,
				                                   reviewed_by_user_id, reviewed_at)
				values (?, ?, ?, 'SELECTED', ?, ?, ?) returning shipment_application_id""", Long.class, shipmentId,
				d.driverId(), vehicleId, now().minusHours(3), hwaju, now().minusHours(2));
	}

	private DriverRef driver(LocalDate licenseExpiry) {
		int n = SEQ.incrementAndGet();
		String name = "수락기사" + n;
		Long userId = jdbc.queryForObject("""
				insert into users (email, password_hash, name, phone, phone_verified_at, is_driver, terms_agreed_at, terms_version,
				                   privacy_agreed_at, privacy_version, created_at)
				select ?, password_hash, ?, phone, phone_verified_at, true, terms_agreed_at, terms_version, privacy_agreed_at, privacy_version, localtimestamp
				from users where email = 'choi@test.com'
				returning user_id""", Long.class, "p35-" + n + "-" + UUID.randomUUID() + "@test.com", name);
		Long driverId = jdbc.queryForObject("""
				insert into drivers (user_id, main_location, license_number, license_expiry_date, freight_certificate_number,
				                     operates_independently, verification_status, verified_at, is_drivable, created_at)
				values (?, '경기', ?, ?, ?, false, 'APPROVED', localtimestamp, true, localtimestamp)
				returning driver_id""", Long.class, userId, "P35-LIC-" + n + "-" + userId, licenseExpiry,
				"P35-CERT-" + n + "-" + userId);
		return new DriverRef(userId, driverId, name);
	}

	private long vehicle(DriverRef owner) {
		return jdbc.queryForObject("""
				insert into vehicles (owner_type, owner_user_id, plate_number, vehicle_type, tonnage, has_lift,
				                      verification_status, verified_at, status, created_at)
				values ('USER', ?, ?, 'CARGO', ?, false, 'APPROVED', localtimestamp, 'AVAILABLE', localtimestamp)
				returning vehicle_id""", Long.class, owner.userId(), "P35차" + owner.userId() + "-" + SEQ.incrementAndGet(),
				FIVE);
	}

	/** 시드① 행을 복사해 상차 시각 · 상태만 바꾼 요청 (이화주물산 회사 요청, CARGO 5톤). requested_at = 상차 하루 전 */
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
				       required_vehicle_type = 'CARGO', required_tonnage = 5.00, requires_lift = false
				where shipment_id = ?""", "[P35] " + id, status, pickupAt, requestedAt, requestedAt, id);
		return id;
	}

	private long grouped(long shipmentId, UUID groupId) {
		jdbc.update("update shipments set group_id = ? where shipment_id = ?", groupId, shipmentId);
		return shipmentId;
	}

	/** 커밋하는 테스트의 뒷정리: 이 요청들에 걸린 알림 · 이력 · 배차 · 지원서 → 요청 → d1 의 차 · 기사 · 회원 */
	private void cleanUp(List<Long> shipmentIds) {
		for (long s : shipmentIds) {
			jdbc.update("delete from notifications where shipment_id = ?", s);
			jdbc.update("delete from shipment_status_histories where shipment_id = ?", s);
			jdbc.update("delete from shipment_assignments where shipment_id = ?", s);
			jdbc.update("delete from shipment_applications where shipment_id = ?", s);
			jdbc.update("delete from shipments where shipment_id = ?", s);
		}
		jdbc.update("delete from vehicles where vehicle_id = ?", v1);
		jdbc.update("delete from drivers where driver_id = ?", d1.driverId());
		jdbc.update("delete from users where user_id = ?", d1.userId());
	}
}
