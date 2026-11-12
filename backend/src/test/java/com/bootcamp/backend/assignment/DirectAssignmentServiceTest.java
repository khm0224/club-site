package com.bootcamp.backend.assignment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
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

import com.bootcamp.backend.assignment.dto.AssignableDriverItem;
import com.bootcamp.backend.assignment.dto.DirectAssignResponse;
import com.bootcamp.backend.assignment.dto.PendingAssignmentItem;
import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.service.AssignmentDecisionService;
import com.bootcamp.backend.assignment.service.DirectAssignmentService;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.support.Ver18Database;
import com.bootcamp.backend.support.Ver18SpringTest;
import com.bootcamp.backend.user.entity.AffiliationType;

import jakarta.persistence.EntityManager;

/**
 * P3-5b 회사 직접 배차 (지원서 없이 우리 회사 소속 기사에게 배차 PENDING) + 후보 기사 목록.
 * 시드에는 화주 겸 운송사인 회사가 없어서, 트랜잭션 안에서 SQL 로 그런 회사(직배운송)를 만들고 끝나면 되돌림:
 *   ADMIN · DISPATCHER · REQUESTER 담당자, DRIVER 소속 기사 2명(직영 d1 · 지입 d2) + 각자 쓰는 회사 명의 차 (vehicle_assignments).
 * 요청은 시드① 복사본을 이 회사 요청으로 바꾼 것 (보낸 사람 = admin). 잠금 테스트만 실제 커밋 후 finally 에서 지움.
 */
@Transactional
class DirectAssignmentServiceTest extends Ver18SpringTest {

	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	private static final BigDecimal FIVE = new BigDecimal("5.00");
	private static final AtomicInteger SEQ = new AtomicInteger();

	private static final String NOT_FOUND = "요청을 찾을 수 없습니다.";
	private static final String TAKEN = "이미 배차된 요청입니다.";
	private static final String PERSONAL = "개인 요청은 직접 배차할 수 없습니다. 지원자 중에서 선정해 주세요.";
	private static final String ROLE_ONLY = "직접 배차는 회사 관리자 · 배차 담당자만 할 수 있습니다.";
	private static final String OUTSIDER = "내 요청만 배차할 수 있습니다.";
	private static final String NOT_OUR_DRIVER = "우리 회사 소속 기사님만 직접 배차할 수 있습니다.";
	private static final String DRIVER_REQUIRED = "기사를 선택해 주세요.";
	private static final String APPLIED = "지원한 기사님은 지원자 목록에서 선정해 주세요.";
	private static final String AUTO_REJECT = "다른 기사님이 선정되었습니다.";
	private static final String NO_VEHICLE = "요청 조건에 맞는 승인된 운행 가능 차량이 없습니다.";
	private static final String PICKUP_PASSED = "상차 시각이 지난 요청입니다.";
	private static final String LICENSE_EXPIRED = "면허 유효기간이 지났습니다. 면허 정보를 갱신해 주세요.";
	private static final String NOT_VERIFIED = "기사 인증을 완료해야 요청을 수락할 수 있습니다.";

	@Autowired
	JdbcTemplate jdbc;
	@Autowired
	EntityManager em;
	@Autowired
	DirectAssignmentService directService;
	@Autowired
	AssignmentDecisionService decisionService;
	@Autowired
	PlatformTransactionManager txManager;

	private long company;
	private long admin;
	private long dispatcher;
	private long requester;
	private CompanyDriver d1;
	private CompanyDriver d2;

	@BeforeEach
	void setUp() {
		int n = SEQ.incrementAndGet();
		company = jdbc.queryForObject("""
				insert into companies (company_name, business_number, business_type, is_shipper, is_carrier, status,
				                       verification_status, verified_at, created_at)
				values (?, ?, 'CORPORATION', true, true, 'ACTIVE', 'APPROVED', localtimestamp, localtimestamp)
				returning company_id""", Long.class, "직배운송" + n, "P35B" + System.nanoTime() % 1_000_000_000L);
		admin = member(company, "ADMIN");
		dispatcher = member(company, "DISPATCHER");
		requester = member(company, "REQUESTER");
		d1 = companyDriver(company, "DIRECT", LocalDate.now(SEOUL).plusYears(3));
		d2 = companyDriver(company, "JIIP", LocalDate.now(SEOUL).plusYears(3));
	}

	// ===== 직접 배차 =====

	@Test
	void 직접_배차하면_배차_PENDING_지원서_없음_요청_ASSIGNED_이력_2행_기사_알림_대기_목록_DIRECT_수락까지() {
		long s = shipment(now().plusDays(3), "REQUESTED");

		DirectAssignResponse r = directService.assign(dispatcher, s, d1.driverId(), d1.vehicleId());
		flushClear();

		assertEquals(AssignmentStatus.PENDING, r.assignmentStatus());
		assertEquals(s, r.shipmentId());
		assertEquals(d1.driverId(), r.driver().driverId());
		assertEquals(d1.name(), r.driver().name());
		assertEquals(d1.vehicleId(), r.vehicle().vehicleId());
		assertEquals(d1.plate(), r.vehicle().plateNumber());

		Map<String, Object> asg = jdbc.queryForMap("select * from shipment_assignments where shipment_id = ?", s);
		assertEquals(r.shipmentAssignmentId(), ((Number) asg.get("shipment_assignment_id")).longValue());
		assertEquals("PENDING", asg.get("status"));
		assertNull(asg.get("shipment_application_id"));
		assertEquals(d1.driverId(), ((Number) asg.get("driver_id")).longValue());
		assertEquals(d1.vehicleId(), ((Number) asg.get("vehicle_id")).longValue());
		assertEquals(dispatcher, ((Number) asg.get("assigned_by_user_id")).longValue());
		assertEquals(company, ((Number) asg.get("carrier_company_id")).longValue()); // 회사 명의 차 → 그 회사
		assertEquals(d1.memberId(), ((Number) asg.get("company_member_id")).longValue());
		assertNull(asg.get("accepted_at"));

		assertEquals("ASSIGNED", shipmentStatus(s));
		assertEquals(List.of("SHIPMENT:REQUESTED>ASSIGNED", "ASSIGNMENT:->PENDING"), history(s));

		List<Map<String, Object>> noti = jdbc.queryForList(
				"select type, title, body from notifications where user_id = ? and shipment_id = ?", d1.userId(), s);
		assertEquals(1, noti.size());
		assertEquals("SHIPMENT_STATUS_CHANGED", noti.get(0).get("type"));
		assertEquals("새 배차 요청이 왔습니다", noti.get(0).get("title"));
		assertEquals("[" + title(s) + "] 배차를 확인하고 수락 · 거절해 주세요.", noti.get(0).get("body"));

		List<PendingAssignmentItem> pending = decisionService.getPending(d1.userId());
		assertEquals(1, pending.size());
		assertEquals(r.shipmentAssignmentId(), pending.get(0).assignment().shipmentAssignmentId());
		assertEquals(PendingAssignmentItem.Source.DIRECT, pending.get(0).source());

		assertEquals(AssignmentStatus.ACCEPTED,
				decisionService.accept(d1.userId(), r.shipmentAssignmentId()).assignmentStatus());
		flushClear();
		assertEquals("ACCEPTED", jdbc.queryForObject(
				"select status from shipment_assignments where shipment_assignment_id = ?", String.class,
				r.shipmentAssignmentId()));
	}

	@Test
	void ADMIN_도_직접_배차할_수_있다() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		directService.assign(admin, s, d2.driverId(), null);
		flushClear();
		assertEquals("ASSIGNED", shipmentStatus(s));
		assertEquals(admin, jdbc.queryForObject(
				"select assigned_by_user_id from shipment_assignments where shipment_id = ?", Long.class, s));
	}

	@Test
	void 차를_안_고르면_조건에_맞는_차를_자동으로() {
		// d1 에게 1톤 회사 차를 하나 더 배정 (번호가 더 커서 후보 목록 앞에 오지만 5톤 요청에 못 씀)
		long small = companyVehicle(company, d1, new BigDecimal("1.00"));
		assertTrue(small > d1.vehicleId());
		long s = shipment(now().plusDays(3), "REQUESTED");

		DirectAssignResponse r = directService.assign(dispatcher, s, d1.driverId(), null);
		flushClear();

		assertEquals(d1.vehicleId(), r.vehicle().vehicleId());
		assertEquals(d1.vehicleId(), jdbc.queryForObject(
				"select vehicle_id from shipment_assignments where shipment_id = ?", Long.class, s));
	}

	@Test
	void 나머지_PENDING_지원서는_자동_거절_알림_철회된_것은_그대로() {
		DriverRef x = outsideDriver(LocalDate.now(SEOUL).plusYears(3));
		DriverRef y = outsideDriver(LocalDate.now(SEOUL).plusYears(3));
		long s = shipment(now().plusDays(3), "REQUESTED");
		long ax = app(s, x, "PENDING");
		long ay = app(s, y, "WITHDRAWN");

		directService.assign(dispatcher, s, d1.driverId(), null);
		flushClear();

		assertEquals("REJECTED", appCol(ax, "status"));
		assertEquals(AUTO_REJECT, appCol(ax, "rejection_reason"));
		assertEquals(String.valueOf(dispatcher), appCol(ax, "reviewed_by_user_id"));
		assertEquals("WITHDRAWN", appCol(ay, "status"));
		List<String> bodies = notifications(x.userId(), "APPLICATION_REJECTED", s);
		assertEquals(1, bodies.size());
		assertTrue(bodies.get(0).contains(AUTO_REJECT), bodies.get(0));
		assertEquals(0, notifications(y.userId(), "APPLICATION_REJECTED", s).size());
	}

	@Test
	void 묶음은_배차된_행이면_남은_가장_작은_행으로_마지막_행일_때만_나머지_거절_남은_행이_없으면_409() {
		UUID g = UUID.randomUUID();
		DriverRef x = outsideDriver(LocalDate.now(SEOUL).plusYears(3));
		long a = grouped(shipment(now().plusDays(3), "REQUESTED"), g);
		long b = grouped(shipment(now().plusDays(3), "REQUESTED"), g);
		long ax = app(a, x, "PENDING");

		DirectAssignResponse first = directService.assign(dispatcher, a, d1.driverId(), null);
		flushClear();
		assertEquals(a, first.shipmentId());
		assertEquals("ASSIGNED", shipmentStatus(a));
		assertEquals("PENDING", appCol(ax, "status")); // b 가 남아 있음

		DirectAssignResponse second = directService.assign(dispatcher, a, d2.driverId(), null); // a 는 이미 배차됨 → b
		flushClear();
		assertEquals(b, second.shipmentId());
		assertEquals("ASSIGNED", shipmentStatus(b));
		assertEquals(d2.driverId(), jdbc.queryForObject(
				"select driver_id from shipment_assignments where shipment_id = ?", Long.class, b));
		assertEquals("REJECTED", appCol(ax, "status")); // 마지막 행 → 나머지 거절
		assertEquals(AUTO_REJECT, appCol(ax, "rejection_reason"));
		assertEquals(1, notifications(x.userId(), "APPLICATION_REJECTED", a).size());

		CompanyDriver d3 = companyDriver(company, "DIRECT", LocalDate.now(SEOUL).plusYears(3));
		assertError(HttpStatus.CONFLICT, TAKEN, () -> directService.assign(dispatcher, b, d3.driverId(), null));
	}

	@Test
	void 단독_요청이_이미_배차됐으면_409() {
		long s = shipment(now().plusDays(3), "ASSIGNED");
		assertError(HttpStatus.CONFLICT, TAKEN, () -> directService.assign(dispatcher, s, d1.driverId(), null));
	}

	// ===== 권한 · 대상 =====

	@Test
	void 개인_요청은_보낸_사람이면_400_외부인이면_403() {
		long park = userId("park@test.com");
		long s = personal(shipment(now().plusDays(3), "REQUESTED"), park);

		assertError(HttpStatus.BAD_REQUEST, PERSONAL, () -> directService.assign(park, s, d1.driverId(), null));
		assertError(HttpStatus.BAD_REQUEST, PERSONAL, () -> directService.getAssignableDrivers(park, s));
		for (long outsider : new long[] { dispatcher, admin }) {
			assertError(HttpStatus.FORBIDDEN, OUTSIDER, () -> directService.assign(outsider, s, d1.driverId(), null));
			assertError(HttpStatus.FORBIDDEN, OUTSIDER, () -> directService.getAssignableDrivers(outsider, s));
		}
		assertUnchanged(s);
	}

	@Test
	void REQUESTER_는_403_외부인은_403_없는_요청은_404() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		for (long memberWithoutRole : new long[] { requester, d1.userId() }) { // 소속이지만 ADMIN · DISPATCHER 아님
			assertError(HttpStatus.FORBIDDEN, ROLE_ONLY,
					() -> directService.assign(memberWithoutRole, s, d1.driverId(), null));
			assertError(HttpStatus.FORBIDDEN, ROLE_ONLY, () -> directService.getAssignableDrivers(memberWithoutRole, s));
		}

		long otherCompanyAdmin = member(companyId("2208162517"), "ADMIN");
		for (long outsider : new long[] { userId("park@test.com"), userId("hwaju@test.com"), otherCompanyAdmin }) {
			assertError(HttpStatus.FORBIDDEN, OUTSIDER, () -> directService.assign(outsider, s, d1.driverId(), null));
			assertError(HttpStatus.FORBIDDEN, OUTSIDER, () -> directService.getAssignableDrivers(outsider, s));
		}
		assertError(HttpStatus.NOT_FOUND, NOT_FOUND,
				() -> directService.assign(dispatcher, Long.MAX_VALUE, d1.driverId(), null));
		assertError(HttpStatus.NOT_FOUND, NOT_FOUND, () -> directService.getAssignableDrivers(dispatcher, Long.MAX_VALUE));
		assertUnchanged(s);
	}

	@Test
	void 우리_회사_ACTIVE_소속_기사가_아니면_400_기사를_안_고르면_400() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long choiDriver = jdbc.queryForObject(
				"select d.driver_id from drivers d join users u on u.user_id = d.user_id where u.email = 'choi@test.com'",
				Long.class); // 한빛운수 소속
		CompanyDriver left = companyDriver(company, "DIRECT", LocalDate.now(SEOUL).plusYears(3));
		jdbc.update("update company_members set status = 'LEFT', left_at = localtimestamp where company_member_id = ?",
				left.memberId());
		DriverRef noMembership = outsideDriver(LocalDate.now(SEOUL).plusYears(3));

		for (long driverId : new long[] { choiDriver, left.driverId(), noMembership.driverId(), Long.MAX_VALUE }) {
			assertError(HttpStatus.BAD_REQUEST, NOT_OUR_DRIVER, () -> directService.assign(dispatcher, s, driverId, null));
		}
		assertError(HttpStatus.BAD_REQUEST, DRIVER_REQUIRED, () -> directService.assign(dispatcher, s, null, null));
		assertUnchanged(s);
	}

	@Test
	void 이_요청에_지원_중인_기사는_409_묶음이면_묶음_어느_행이든() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long mine = app(s, d1, "PENDING");
		assertError(HttpStatus.CONFLICT, APPLIED, () -> directService.assign(dispatcher, s, d1.driverId(), null));
		assertUnchanged(s);
		assertEquals("PENDING", appCol(mine, "status"));

		UUID g = UUID.randomUUID();
		long a = grouped(shipment(now().plusDays(3), "REQUESTED"), g);
		long b = grouped(shipment(now().plusDays(3), "REQUESTED"), g);
		app(b, d2, "PENDING");
		assertError(HttpStatus.CONFLICT, APPLIED, () -> directService.assign(dispatcher, a, d2.driverId(), null));
		assertUnchanged(a);
	}

	@Test
	void 지원했다가_철회한_기사는_직접_배차된다() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long withdrawn = app(s, d1, "WITHDRAWN");
		directService.assign(dispatcher, s, d1.driverId(), null);
		flushClear();
		assertEquals("ASSIGNED", shipmentStatus(s));
		assertEquals("WITHDRAWN", appCol(withdrawn, "status"));
	}

	// ===== 조건 검사 =====

	@Test
	void 그_기사가_쓸_수_없는_차면_400_아무것도_안_바뀐다() {
		DriverRef x = outsideDriver(LocalDate.now(SEOUL).plusYears(3));
		long s = shipment(now().plusDays(3), "REQUESTED");
		long ax = app(s, x, "PENDING");

		assertError(HttpStatus.BAD_REQUEST, NO_VEHICLE,
				() -> directService.assign(dispatcher, s, d1.driverId(), d2.vehicleId()));
		assertUnchanged(s);
		assertEquals("PENDING", appCol(ax, "status"));
	}

	@Test
	void 상차_지남_면허_만료_인증_전은_화주에게_400_아무것도_안_바뀐다() {
		DriverRef x = outsideDriver(LocalDate.now(SEOUL).plusYears(3));
		long passed = shipment(now().minusHours(1), "REQUESTED");
		long ax = app(passed, x, "PENDING");
		assertError(HttpStatus.BAD_REQUEST, PICKUP_PASSED,
				() -> directService.assign(dispatcher, passed, d1.driverId(), null));
		assertUnchanged(passed);
		assertEquals("PENDING", appCol(ax, "status"));

		long s = shipment(now().plusDays(3), "REQUESTED");
		jdbc.update("update drivers set license_expiry_date = ? where driver_id = ?",
				LocalDate.now(SEOUL).minusDays(1), d2.driverId());
		assertError(HttpStatus.BAD_REQUEST, LICENSE_EXPIRED,
				() -> directService.assign(dispatcher, s, d2.driverId(), null));
		assertUnchanged(s);

		jdbc.update("update drivers set verification_status = 'NOT_APPROVED', verified_at = null where driver_id = ?",
				d1.driverId());
		assertError(HttpStatus.BAD_REQUEST, NOT_VERIFIED, // 기사용 403 이 아니라 화주에게 400
				() -> directService.assign(dispatcher, s, d1.driverId(), null));
		assertUnchanged(s);
	}

	// ===== 후보 기사 목록 =====

	@Test
	void 후보는_우리_회사_ACTIVE_DRIVER_소속만_check_는_직접_배차_조건_그대로() {
		CompanyDriver applied = companyDriver(company, "DIRECT", LocalDate.now(SEOUL).plusYears(3));
		CompanyDriver left = companyDriver(company, "DIRECT", LocalDate.now(SEOUL).plusYears(3));
		jdbc.update("update company_members set status = 'LEFT', left_at = localtimestamp where company_member_id = ?",
				left.memberId());
		jdbc.update("update drivers set license_expiry_date = ? where driver_id = ?",
				LocalDate.now(SEOUL).minusDays(1), d2.driverId());
		long s = shipment(now().plusDays(3), "REQUESTED");
		app(s, applied, "PENDING");

		List<AssignableDriverItem> list = directService.getAssignableDrivers(dispatcher, s);

		assertEquals(List.of(d1.driverId(), d2.driverId(), applied.driverId()),
				list.stream().map(AssignableDriverItem::driverId).toList()); // 이름순 (choi · 담당자 · LEFT 없음)
		AssignableDriverItem first = list.get(0);
		assertEquals(d1.name(), first.name());
		assertEquals(AffiliationType.DIRECT, first.affiliationType());
		assertTrue(first.check().canAssign());
		assertNull(first.check().blockedReason());
		assertEquals(d1.plate(), first.check().suitablePlateNumber());

		AssignableDriverItem second = list.get(1);
		assertEquals(AffiliationType.JIIP, second.affiliationType());
		assertFalse(second.check().canAssign());
		assertEquals(LICENSE_EXPIRED, second.check().blockedReason());

		AssignableDriverItem third = list.get(2);
		assertFalse(third.check().canAssign());
		assertEquals(APPLIED, third.check().blockedReason());
		assertNull(third.check().suitablePlateNumber());

		assertEquals(3, directService.getAssignableDrivers(admin, s).size());
	}

	@Test
	void 후보_check_는_직접_배차가_쓸_행_기준_남은_행이_없으면_이미_배차됨() {
		UUID g = UUID.randomUUID();
		// 배차된 행은 상차가 지났지만 남은 행은 3일 뒤 → 남은 행 기준이면 통과
		long passedAssigned = grouped(shipment(now().minusHours(2), "ASSIGNED"), g);
		long open = grouped(shipment(now().plusDays(3), "REQUESTED"), g);
		AssignableDriverItem.Check c = directService.getAssignableDrivers(dispatcher, passedAssigned).get(0).check();
		assertTrue(c.canAssign(), String.valueOf(c.blockedReason()));

		jdbc.update("update shipments set status = 'ASSIGNED' where shipment_id = ?", open);
		for (AssignableDriverItem i : directService.getAssignableDrivers(dispatcher, passedAssigned)) {
			assertFalse(i.check().canAssign());
			assertEquals(TAKEN, i.check().blockedReason());
		}
		long single = shipment(now().plusDays(3), "ASSIGNED");
		assertEquals(TAKEN, directService.getAssignableDrivers(dispatcher, single).get(0).check().blockedReason());
	}

	// ===== 잠금 =====

	/**
	 * 잠금 확인 (ApplicationReviewServiceTest 선정 잠금 테스트와 같은 방법): 테스트 트랜잭션 밖에서 회사 · 기사 · 차량 · 요청을 커밋해 두고,
	 * 직접 배차 트랜잭션을 열어 둔 채 다른 연결로 요청 · 기사 · 차량 행을 FOR SHARE NOWAIT → 모두 55P03. 끝나면 지움.
	 */
	@Test
	@Transactional(propagation = Propagation.NOT_SUPPORTED)
	void 직접_배차_중에는_요청_기사_차량_행이_잠긴다() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		try {
			new TransactionTemplate(txManager).executeWithoutResult(tx -> {
				directService.assign(dispatcher, s, d1.driverId(), null);
				em.flush();
				try (var other = Ver18Database.get().getPostgresDatabase().getConnection();
						var st = other.createStatement()) {
					other.setAutoCommit(false);
					for (String row : List.of("shipments where shipment_id = " + s,
							"drivers where driver_id = " + d1.driverId(), "vehicles where vehicle_id = " + d1.vehicleId())) {
						SQLException e = assertThrows(SQLException.class,
								() -> st.execute("select 1 from " + row + " for share nowait"), row);
						assertEquals("55P03", e.getSQLState(), row); // lock_not_available
						other.rollback();
					}
				} catch (SQLException e) {
					throw new IllegalStateException(e);
				}
				tx.setRollbackOnly();
			});
			assertEquals("REQUESTED", shipmentStatus(s)); // 되돌려짐
		} finally {
			jdbc.update("delete from shipments where shipment_id = ?", s);
			deleteFixture();
		}
	}

	// ===== helpers =====

	private record DriverRef(long userId, long driverId, String name) {
	}

	private record CompanyDriver(long userId, long driverId, String name, long memberId, long vehicleId, String plate) {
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

	/** 실패한 직접 배차 뒤: 요청 REQUESTED, 배차 없음, 이력 없음, 직접 배차 · 자동 거절 알림 없음 */
	private void assertUnchanged(long shipmentId) {
		flushClear();
		assertEquals("REQUESTED", shipmentStatus(shipmentId));
		assertEquals(0, jdbc.queryForObject("select count(*) from shipment_assignments where shipment_id = ?",
				Integer.class, shipmentId));
		assertEquals(List.of(), history(shipmentId));
		assertEquals(0, jdbc.queryForObject("""
				select count(*) from notifications where shipment_id = ?
				  and type in ('SHIPMENT_STATUS_CHANGED', 'APPLICATION_REJECTED')""", Integer.class, shipmentId));
	}

	private long userId(String email) {
		return jdbc.queryForObject("select user_id from users where email = ?", Long.class, email);
	}

	private long companyId(String businessNumber) {
		return jdbc.queryForObject("select company_id from companies where business_number = ?", Long.class,
				businessNumber);
	}

	private String shipmentStatus(long shipmentId) {
		return jdbc.queryForObject("select status from shipments where shipment_id = ?", String.class, shipmentId);
	}

	private String title(long shipmentId) {
		return jdbc.queryForObject("select title from shipments where shipment_id = ?", String.class, shipmentId);
	}

	private String appCol(long applicationId, String column) {
		return jdbc.queryForObject(
				"select " + column + "::text from shipment_applications where shipment_application_id = ?",
				String.class, applicationId);
	}

	/** "SHIPMENT:REQUESTED>ASSIGNED" 처럼 기록 순서대로 (처음 생성 = from 없음 → "-") */
	private List<String> history(long shipmentId) {
		return jdbc.queryForList("""
				select target_type || ':' || coalesce(from_status, '-') || '>' || to_status
				from shipment_status_histories where shipment_id = ? order by history_id""", String.class, shipmentId);
	}

	private List<String> notifications(long userId, String type, long shipmentId) {
		return jdbc.queryForList("select body from notifications where user_id = ? and type = ? and shipment_id = ?",
				String.class, userId, type, shipmentId);
	}

	private long app(long shipmentId, DriverRef d, String status) {
		return app(shipmentId, d.driverId(), status);
	}

	private long app(long shipmentId, CompanyDriver d, String status) {
		return app(shipmentId, d.driverId(), status);
	}

	/** DB 규칙에 맞춘 지원서 한 행 (차 미지정): WITHDRAWN 은 철회 시각 */
	private long app(long shipmentId, long driverId, String status) {
		LocalDateTime appliedAt = now().minusHours(1);
		return jdbc.queryForObject("""
				insert into shipment_applications (shipment_id, driver_id, status, applied_at, withdrawn_at)
				values (?, ?, ?, ?, ?) returning shipment_application_id""", Long.class, shipmentId, driverId, status,
				appliedAt, "WITHDRAWN".equals(status) ? appliedAt.plusMinutes(10) : null);
	}

	/** 소속 없는 개인 기사 + 본인 차 (5톤 CARGO) */
	private DriverRef outsideDriver(LocalDate licenseExpiry) {
		DriverRef d = driver(licenseExpiry);
		jdbc.update("""
				insert into vehicles (owner_type, owner_user_id, plate_number, vehicle_type, tonnage, has_lift,
				                      verification_status, verified_at, status, created_at)
				values ('USER', ?, ?, 'CARGO', ?, false, 'APPROVED', localtimestamp, 'AVAILABLE', localtimestamp)""",
				d.userId(), "P35B차" + SEQ.incrementAndGet(), FIVE);
		return d;
	}

	private DriverRef driver(LocalDate licenseExpiry) {
		int n = SEQ.incrementAndGet();
		String name = String.format("직배기사%05d", n); // 이름순 = 만든 순
		Long userId = jdbc.queryForObject("""
				insert into users (email, password_hash, name, phone, phone_verified_at, is_driver, terms_agreed_at, terms_version,
				                   privacy_agreed_at, privacy_version, created_at)
				select ?, password_hash, ?, phone, phone_verified_at, true, terms_agreed_at, terms_version, privacy_agreed_at, privacy_version, localtimestamp
				from users where email = 'choi@test.com'
				returning user_id""", Long.class, "p35b-" + n + "@test.com", name);
		Long driverId = jdbc.queryForObject("""
				insert into drivers (user_id, main_location, license_number, license_expiry_date, freight_certificate_number,
				                     operates_independently, verification_status, verified_at, is_drivable, created_at)
				values (?, '경기', ?, ?, ?, false, 'APPROVED', localtimestamp, true, localtimestamp)
				returning driver_id""", Long.class, userId, "P35B-LIC-" + n, licenseExpiry, "P35B-CERT-" + n);
		return new DriverRef(userId, driverId, name);
	}

	/** 이 회사 DRIVER 소속 기사 + 회사 명의 5톤 차를 그 기사에게 배정 */
	private CompanyDriver companyDriver(long companyId, String affiliation, LocalDate licenseExpiry) {
		DriverRef d = driver(licenseExpiry);
		Long memberId = jdbc.queryForObject("""
				insert into company_members (user_id, company_id, affiliation_type, status, requested_at, approved_at, joined_at)
				values (?, ?, ?, 'ACTIVE', localtimestamp, localtimestamp, localtimestamp)
				returning company_member_id""", Long.class, d.userId(), companyId, affiliation);
		jdbc.update("insert into company_member_roles (company_member_id, role) values (?, 'DRIVER')", memberId);
		CompanyDriver cd = new CompanyDriver(d.userId(), d.driverId(), d.name(), memberId, 0, null);
		long v = companyVehicle(companyId, cd, FIVE);
		String plate = jdbc.queryForObject("select plate_number from vehicles where vehicle_id = ?", String.class, v);
		return new CompanyDriver(d.userId(), d.driverId(), d.name(), memberId, v, plate);
	}

	/** 회사 명의 CARGO 차를 만들어 이 소속 기사에게 배정 (vehicle_assignments) */
	private long companyVehicle(long companyId, CompanyDriver d, BigDecimal tonnage) {
		Long v = jdbc.queryForObject("""
				insert into vehicles (owner_type, owner_company_id, plate_number, vehicle_type, tonnage, has_lift,
				                      verification_status, verified_at, status, created_at)
				values ('COMPANY', ?, ?, 'CARGO', ?, false, 'APPROVED', localtimestamp, 'AVAILABLE', localtimestamp)
				returning vehicle_id""", Long.class, companyId, "P35B회사차" + SEQ.incrementAndGet(), tonnage);
		jdbc.update("""
				insert into vehicle_assignments (vehicle_id, driver_id, company_member_id, assigned_at)
				values (?, ?, ?, localtimestamp)""", v, d.driverId(), d.memberId());
		return v;
	}

	/** 이 회사의 ACTIVE 담당자 한 명 (역할 하나) → user_id */
	private long member(long companyId, String role) {
		int n = SEQ.incrementAndGet();
		Long userId = jdbc.queryForObject("""
				insert into users (email, password_hash, name, phone, phone_verified_at, is_requester, terms_agreed_at, terms_version,
				                   privacy_agreed_at, privacy_version, created_at)
				select ?, password_hash, ?, phone, phone_verified_at, true, terms_agreed_at, terms_version, privacy_agreed_at, privacy_version, localtimestamp
				from users where email = 'hwaju@test.com'
				returning user_id""", Long.class, "p35b-m" + n + "@test.com", "담당자" + n);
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
				where shipment_id = ?""", "[P35B] " + id, status, pickupAt, requestedAt, requestedAt, company, admin,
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

	/** 잠금 테스트용: setUp 이 커밋한 회사 · 담당자 · 기사 · 차량을 지움 */
	private void deleteFixture() {
		jdbc.update("""
				delete from vehicle_assignments where vehicle_id in
				  (select vehicle_id from vehicles where owner_company_id = ?)""", company);
		jdbc.update("delete from vehicles where owner_company_id = ?", company);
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
	}
}
