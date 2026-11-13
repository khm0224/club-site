package com.bootcamp.backend.assignment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.dto.ApplyRequest;
import com.bootcamp.backend.assignment.dto.PendingAssignmentItem;
import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentApplicationStatus;
import com.bootcamp.backend.assignment.service.AcceptService;
import com.bootcamp.backend.assignment.service.ApplicationReviewService;
import com.bootcamp.backend.assignment.service.ApplicationService;
import com.bootcamp.backend.assignment.service.AssignmentCreator;
import com.bootcamp.backend.assignment.service.AssignmentDecisionService;
import com.bootcamp.backend.assignment.service.AssignmentExpiryService;
import com.bootcamp.backend.request.service.ShipmentService;
import com.bootcamp.backend.support.TestAssignments;
import com.bootcamp.backend.support.Ver18SpringTest;

import jakarta.persistence.EntityManager;

/**
 * 10번 #16 수락 대기(PENDING) 배차 자동 만료 + 응답 기한(acceptDeadline) 응답 칸.
 * 트랜잭션 안에서 SQL 로 기사 · 차량 · 요청을 만들고 끝나면 되돌림. 기한은 assigned_at · pickup_at 을 SQL 로 옮겨서 만들고
 * expireDue(now) 에 "지금"을 직접 넘김 (스케줄러는 테스트에서 꺼져 있음, 기다리지 않음).
 * 요청은 시드① 복사본 = 이화주물산 회사 요청 (보낸 사람 hwaju).
 */
@Transactional
class AssignmentExpiryServiceTest extends Ver18SpringTest {

	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	private static final BigDecimal FIVE = new BigDecimal("5.00");
	private static final AtomicInteger SEQ = new AtomicInteger();

	private static final String REASON = "수락 기한이 지나 자동으로 취소됐어요.";
	private static final String DRIVER_TEXT = "수락 기한이 지나 배차가 취소됐어요.";
	private static final String SHIPPER_REOPENED = "기사님이 기한 안에 수락하지 않아 다시 모집해요.";
	private static final String SHIPPER_PICKUP_PASSED = "기사님이 기한 안에 수락하지 않아 배차가 취소됐어요. 상차 시각이 지나 기사에게 다시 공개하지 않았습니다.";

	@Autowired
	JdbcTemplate jdbc;
	@Autowired
	EntityManager em;
	@Autowired
	AssignmentExpiryService expiryService;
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
	ShipmentService shipmentService;

	private long hwaju;
	private DriverRef d1;
	private long v1;

	@BeforeEach
	void setUp() {
		hwaju = jdbc.queryForObject("select user_id from users where email = 'hwaju@test.com'", Long.class);
		d1 = driver();
		v1 = vehicle(d1);
	}

	// ===== 만료 =====

	@Test
	void 선정_배차가_기한을_넘기면_CANCELLED_사유_요청_다시_공고_지원서_취소_이력_SYSTEM_알림_둘_재지원_가능() {
		long s = shipment(now().plusDays(3));
		long a = app(s, d1);
		long id = reviewService.select(hwaju, a, null).shipmentAssignmentId();
		flushClear();
		assignedAt(id, now().minusHours(3)); // 기한 = 배차 + 2시간 = 1시간 전

		AssignmentExpiryService.Result r = expiryService.expireDue(now());
		flushClear();

		assertTrue(r.expired() >= 1, r.toString());
		assertEquals(0, r.failed(), r.toString());
		assertEquals("CANCELLED", assignmentCol(id, "status"));
		assertEquals(REASON, assignmentCol(id, "cancellation_reason"));
		assertNotNull(assignmentCol(id, "ended_at"));
		assertEquals("CANCELLED", appCol(a, "status"));
		assertNotNull(appCol(a, "cancelled_at"));
		assertEquals("REQUESTED", shipmentStatus(s));
		assertTrue(openIds().contains(s));
		assertEquals(List.of("SHIPMENT:REQUESTED>ASSIGNED", "ASSIGNMENT:->PENDING", "ASSIGNMENT:PENDING>CANCELLED",
				"SHIPMENT:ASSIGNED>REQUESTED"), history(s));
		assertEquals(List.of("SYSTEM:-:" + REASON, "SYSTEM:-:" + REASON), systemRows(s));

		List<String> driverBodies = notifications(d1.userId(), s);
		assertEquals(1, driverBodies.size());
		assertTrue(driverBodies.get(0).contains("[" + title(s) + "]"), driverBodies.get(0));
		assertTrue(driverBodies.get(0).contains(DRIVER_TEXT), driverBodies.get(0));
		List<String> shipperBodies = notifications(hwaju, s);
		assertEquals(1, shipperBodies.size());
		assertTrue(shipperBodies.get(0).contains("[" + title(s) + "]"), shipperBodies.get(0));
		assertTrue(shipperBodies.get(0).contains(SHIPPER_REOPENED), shipperBodies.get(0));

		// 같은 요청 재지원 허용 (만료도 취소로 세어 10번 제한에 들어감 — 지원서 행이 남아 있으므로)
		var again = applicationService.apply(d1.userId(), s, new ApplyRequest(null, null));
		assertEquals(ShipmentApplicationStatus.PENDING, again.status());
	}

	@Test
	void 직접_배차가_기한을_넘기면_CANCELLED_요청_다시_공고_이력_SYSTEM_알림_둘() {
		long s = shipment(now().plusDays(3));
		long id = direct(s, d1, v1, AssignmentStatus.PENDING);
		flushClear();
		assignedAt(id, now().minusHours(3));

		expiryService.expireDue(now());
		flushClear();

		assertEquals("CANCELLED", assignmentCol(id, "status"));
		assertEquals(REASON, assignmentCol(id, "cancellation_reason"));
		assertEquals("REQUESTED", shipmentStatus(s));
		assertTrue(openIds().contains(s));
		assertEquals(List.of("SYSTEM:-:" + REASON, "SYSTEM:-:" + REASON), systemRows(s));
		assertEquals(1, notifications(d1.userId(), s).size());
		assertEquals(1, notifications(hwaju, s).size());
	}

	@Test
	void 기한_전_PENDING_과_ACCEPTED_는_그대로() {
		long fresh = direct(shipment(now().plusDays(3)), d1, v1, AssignmentStatus.PENDING); // 방금 배차
		DriverRef d2 = driver();
		long notDue = direct(shipment(now().plusDays(4)), d2, vehicle(d2), AssignmentStatus.PENDING);
		DriverRef d3 = driver();
		long accepted = direct(shipment(now().plusDays(5)), d3, vehicle(d3), AssignmentStatus.ACCEPTED);
		flushClear();
		assignedAt(notDue, now().minusHours(1)); // 후보(30분 지남)지만 기한 = 1시간 뒤
		assignedAt(accepted, now().minusHours(5));

		expiryService.expireDue(now());
		flushClear();

		assertEquals("PENDING", assignmentCol(fresh, "status"));
		assertEquals("PENDING", assignmentCol(notDue, "status"));
		assertEquals("ACCEPTED", assignmentCol(accepted, "status"));
	}

	@Test
	void 두_번_돌려도_더_바뀌는_것이_없다() {
		long s = shipment(now().plusDays(3));
		long id = direct(s, d1, v1, AssignmentStatus.PENDING);
		flushClear();
		assignedAt(id, now().minusHours(3));
		expiryService.expireDue(now());
		flushClear();
		List<String> historyAfterFirst = history(s);

		AssignmentExpiryService.Result second = expiryService.expireDue(now());
		flushClear();

		assertEquals(0, second.expired(), second.toString());
		assertEquals(0, second.failed(), second.toString());
		assertEquals(historyAfterFirst, history(s));
		assertEquals(1, notifications(d1.userId(), s).size());
		assertEquals(1, notifications(hwaju, s).size());
		assertEquals("CANCELLED", assignmentCol(id, "status"));
	}

	@Test
	void 묶음_3대_중_한_행이_만료되면_그_행만_다시_열린다() {
		UUID g = UUID.randomUUID();
		long rowA = grouped(shipment(now().plusDays(3)), g);
		long rowB = grouped(shipment(now().plusDays(3)), g);
		long rowC = grouped(shipment(now().plusDays(3)), g);
		long expiring = direct(rowB, d1, v1, AssignmentStatus.PENDING);
		DriverRef d2 = driver();
		long staying = direct(rowC, d2, vehicle(d2), AssignmentStatus.PENDING);
		flushClear();
		assertEquals(1, groupRemaining(rowA));
		assignedAt(expiring, now().minusHours(3));

		expiryService.expireDue(now());
		flushClear();

		assertEquals("CANCELLED", assignmentCol(expiring, "status"));
		assertEquals("REQUESTED", shipmentStatus(rowB));
		assertEquals("PENDING", assignmentCol(staying, "status"));
		assertEquals("ASSIGNED", shipmentStatus(rowC));
		assertEquals("REQUESTED", shipmentStatus(rowA));
		assertEquals(2, groupRemaining(rowA));
	}

	@Test
	void 상차_10분_전에_배차되고_상차_1분_뒤에_돌리면_만료_화주에게_다시_공개_안_됨() {
		LocalDateTime pickup = now().minusMinutes(1);
		long s = shipment(pickup);
		long a = selectedApp(s, d1, v1);
		long id = TestAssignments.create(em, assignmentCreator, s, d1.driverId(), v1, a, hwaju,
				AssignmentStatus.PENDING);
		flushClear();
		assignedAt(id, pickup.minusMinutes(10)); // 기한 = 상차 시각 (최소 30분이 상차를 넘음)

		expiryService.expireDue(pickup.plusMinutes(1));
		flushClear();

		assertEquals("CANCELLED", assignmentCol(id, "status"));
		assertEquals("CANCELLED", appCol(a, "status"));
		assertEquals("REQUESTED", shipmentStatus(s));
		assertFalse(openIds().contains(s));
		List<String> shipperBodies = notifications(hwaju, s);
		assertEquals(1, shipperBodies.size());
		assertTrue(shipperBodies.get(0).contains(SHIPPER_PICKUP_PASSED), shipperBodies.get(0));
		assertFalse(shipperBodies.get(0).contains("다시 모집해요"), shipperBodies.get(0));
	}

	// ===== 응답 칸 acceptDeadline (PENDING 일 때만) =====

	@Test
	void 수락_대기_목록_내_지원_공고_상세_화주_상세에_수락_기한_수락하면_null() {
		long s = shipment(now().plusDays(3));
		long a = app(s, d1);
		long id = reviewService.select(hwaju, a, null).shipmentAssignmentId();
		flushClear();
		LocalDateTime assigned = now().minusMinutes(20);
		assignedAt(id, assigned);
		LocalDateTime deadline = assigned.plusHours(2);

		PendingAssignmentItem item = decisionService.getPending(d1.userId()).stream()
				.filter(i -> i.assignment().shipmentAssignmentId() == id).findFirst().orElseThrow();
		assertEquals(deadline, item.acceptDeadline());
		assertEquals(deadline, myItemDeadline(a));
		assertEquals(deadline, acceptService.getOpenDetail(d1.userId(), s).myApplication().acceptDeadline());
		assertEquals(deadline, shipmentService.getDetail(hwaju, s).assignment().acceptDeadline());

		decisionService.accept(d1.userId(), id);
		flushClear();
		assertNull(myItemDeadline(a));
		assertNull(acceptService.getOpenDetail(d1.userId(), s).myApplication().acceptDeadline());
		assertNull(shipmentService.getDetail(hwaju, s).assignment().acceptDeadline());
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

	private void assignedAt(long assignmentId, LocalDateTime at) {
		jdbc.update("update shipment_assignments set assigned_at = ? where shipment_assignment_id = ?", at,
				assignmentId);
	}

	private long direct(long shipmentId, DriverRef d, long vehicleId, AssignmentStatus initial) {
		return TestAssignments.create(em, assignmentCreator, shipmentId, d.driverId(), vehicleId, null, hwaju,
				initial);
	}

	private LocalDateTime myItemDeadline(long applicationId) {
		return applicationService.getMine(d1.userId(), null, 1, 50).getContent().stream()
				.filter(i -> i.application().shipmentApplicationId() == applicationId).findFirst()
				.orElseThrow(() -> new AssertionError("내 지원 목록에 없음: " + applicationId)).acceptDeadline();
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

	/** 시스템이 남긴 이력: "SYSTEM:-(변경자 없음):사유" */
	private List<String> systemRows(long shipmentId) {
		return jdbc.queryForList("""
				select changed_by_type || ':' || coalesce(changed_by_user_id::text, '-') || ':' || coalesce(reason, '')
				from shipment_status_histories where shipment_id = ? and changed_by_type = 'SYSTEM'
				order by history_id""", String.class, shipmentId);
	}

	private List<String> notifications(long userId, long shipmentId) {
		return jdbc.queryForList("""
				select title || ' / ' || body from notifications
				where user_id = ? and type = 'ASSIGNMENT_CANCELLED' and shipment_id = ? order by notification_id""",
				String.class, userId, shipmentId);
	}

	private long app(long shipmentId, DriverRef d) {
		return jdbc.queryForObject("""
				insert into shipment_applications (shipment_id, driver_id, status, applied_at)
				values (?, ?, 'PENDING', ?) returning shipment_application_id""", Long.class, shipmentId, d.driverId(),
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

	private DriverRef driver() {
		int n = SEQ.incrementAndGet();
		String name = "만료기사" + n;
		Long userId = jdbc.queryForObject("""
				insert into users (email, password_hash, name, phone, phone_verified_at, is_driver, terms_agreed_at, terms_version,
				                   privacy_agreed_at, privacy_version, created_at)
				select ?, password_hash, ?, phone, phone_verified_at, true, terms_agreed_at, terms_version, privacy_agreed_at, privacy_version, localtimestamp
				from users where email = 'choi@test.com'
				returning user_id""", Long.class, "p3e-" + n + "-" + UUID.randomUUID() + "@test.com", name);
		Long driverId = jdbc.queryForObject("""
				insert into drivers (user_id, main_location, license_number, license_expiry_date, freight_certificate_number,
				                     operates_independently, verification_status, verified_at, is_drivable, created_at)
				values (?, '경기', ?, ?, ?, false, 'APPROVED', localtimestamp, true, localtimestamp)
				returning driver_id""", Long.class, userId, "P3E-LIC-" + n + "-" + userId,
				LocalDate.now(SEOUL).plusYears(3), "P3E-CERT-" + n + "-" + userId);
		return new DriverRef(userId, driverId, name);
	}

	private long vehicle(DriverRef owner) {
		return jdbc.queryForObject("""
				insert into vehicles (owner_type, owner_user_id, plate_number, vehicle_type, tonnage, has_lift,
				                      verification_status, verified_at, status, created_at)
				values ('USER', ?, ?, 'CARGO', ?, false, 'APPROVED', localtimestamp, 'AVAILABLE', localtimestamp)
				returning vehicle_id""", Long.class, owner.userId(), "P3E차" + owner.userId() + "-" + SEQ.incrementAndGet(),
				FIVE);
	}

	/** 시드① 행을 복사해 상차 시각만 바꾼 REQUESTED 요청 (이화주물산 회사 요청, CARGO 5톤). requested_at = 상차 하루 전 */
	private long shipment(LocalDateTime pickupAt) {
		String cols = String.join(", ", jdbc.queryForList("""
				select column_name from information_schema.columns
				where table_name = 'shipments' and column_name <> 'shipment_id' order by ordinal_position""",
				String.class));
		Long id = jdbc.queryForObject("insert into shipments (" + cols + ") select " + cols
				+ " from shipments where title like '[시드①]%' returning shipment_id", Long.class);
		LocalDateTime requestedAt = pickupAt.minusDays(1);
		jdbc.update("""
				update shipments set title = ?, status = 'REQUESTED', pickup_at = ?, requested_at = ?,
				       excluded_cargo_confirmed_at = ?, updated_at = null, delivery_at = null, delivery_due_at = null,
				       group_id = null, required_vehicle_type = 'CARGO', required_tonnage = 5.00, requires_lift = false
				where shipment_id = ?""", "[P3E] " + id, pickupAt, requestedAt, requestedAt, id);
		return id;
	}

	private long grouped(long shipmentId, UUID groupId) {
		jdbc.update("update shipments set group_id = ? where shipment_id = ?", groupId, shipmentId);
		return shipmentId;
	}
}
