package com.bootcamp.backend.assignment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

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
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.dto.AssignableDriverItem;
import com.bootcamp.backend.assignment.service.ApplicationReviewService;
import com.bootcamp.backend.assignment.service.DirectAssignmentService;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.support.Ver18SpringTest;
import com.bootcamp.backend.user.dto.BlockRequest;
import com.bootcamp.backend.user.service.UserBlockService;

import jakarta.persistence.EntityManager;

/**
 * P6 차단 (B5) 을 P3 화주 쪽에 연결: 요청 보낸 사람(admin) ↔ 기사 사이에 진행 중 차단이 있으면 (누가 차단했든)
 * 지원자 목록 · 직접 배차 후보에서 빠지고, 선정 404 · 직접 배차 400 (아무것도 안 바뀜). 풀면 다시 보임.
 * 처리하는 사람(dispatcher)이 아니라 요청 보낸 사람 기준. 자동 거절은 차단과 상관없이 그대로.
 */
@Transactional
class P3BlockFilterTest extends Ver18SpringTest {

	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	private static final BigDecimal FIVE = new BigDecimal("5.00");
	private static final AtomicInteger SEQ = new AtomicInteger();

	private static final String APP_NOT_FOUND = "지원서를 찾을 수 없습니다.";
	private static final String CANNOT_ASSIGN = "배차할 수 없는 기사님입니다.";
	private static final String AUTO_REJECT = "다른 기사님이 선정되었습니다.";

	@Autowired
	JdbcTemplate jdbc;
	@Autowired
	EntityManager em;
	@Autowired
	ApplicationReviewService reviewService;
	@Autowired
	DirectAssignmentService directService;
	@Autowired
	UserBlockService blockService;

	private long company;
	private long admin;
	private long dispatcher;
	private Driver d1;
	private Driver d2;
	private Driver cd1;
	private Driver cd2;

	@BeforeEach
	void setUp() {
		company = jdbc.queryForObject("""
				insert into companies (company_name, business_number, business_type, is_shipper, is_carrier, status,
				                       verification_status, verified_at, created_at)
				values (?, ?, 'CORPORATION', true, true, 'ACTIVE', 'APPROVED', localtimestamp, localtimestamp)
				returning company_id""", Long.class, "차단운송" + SEQ.incrementAndGet(),
				"P6B3" + System.nanoTime() % 1_000_000_000L);
		admin = member("ADMIN");
		dispatcher = member("DISPATCHER");
		d1 = outsideDriver();
		d2 = outsideDriver();
		cd1 = companyDriver();
		cd2 = companyDriver();
	}

	// ===== 지원자 목록 · 선정 =====

	@Test
	void 차단_관계인_기사의_지원서는_지원자_목록에서_빠지고_풀면_다시_보인다() {
		long s = shipment();
		long a1 = app(s, d1);
		long a2 = app(s, d2);
		assertEquals(List.of(a1, a2), applicantIds(s));

		blockService.block(admin, new BlockRequest(d1.userId(), null)); // 화주가 차단
		assertEquals(List.of(a2), applicantIds(s));
		blockService.release(admin, d1.userId());
		assertEquals(List.of(a1, a2), applicantIds(s));

		blockService.block(d2.userId(), new BlockRequest(admin, null)); // 기사가 차단해도 같음
		assertEquals(List.of(a1), applicantIds(s));
	}

	@Test
	void 차단_관계인_기사는_선정하면_404_아무것도_안_바뀌고_풀면_선정된다() {
		long s = shipment();
		long a1 = app(s, d1);
		blockService.block(d1.userId(), new BlockRequest(admin, "연락이 안 됨"));
		flushClear();

		assertError(HttpStatus.NOT_FOUND, APP_NOT_FOUND, () -> reviewService.select(dispatcher, a1, null));
		assertUnchanged(s);
		assertEquals("PENDING", appStatus(a1));

		blockService.release(d1.userId(), admin);
		reviewService.select(dispatcher, a1, null);
		flushClear();
		assertEquals("SELECTED", appStatus(a1));
		assertEquals("ASSIGNED", shipmentStatus(s));
	}

	// ===== 직접 배차 후보 · 직접 배차 =====

	@Test
	void 차단_관계인_기사는_직접_배차_후보에서_빠지고_풀면_다시_보인다() {
		long s = shipment();
		pastRejectedApp(cd1); // 차단은 운송으로 엮인 적 있는 상대만 (REPORT 14)
		assertEquals(List.of(cd1.driverId(), cd2.driverId()), assignableIds(s));

		blockService.block(admin, new BlockRequest(cd1.userId(), null));
		assertEquals(List.of(cd2.driverId()), assignableIds(s));

		blockService.release(admin, cd1.userId());
		assertEquals(List.of(cd1.driverId(), cd2.driverId()), assignableIds(s));
	}

	@Test
	void 차단_관계인_기사에게_직접_배차하면_400_아무것도_안_바뀐다() {
		long s = shipment();
		pastRejectedApp(cd1);
		blockService.block(cd1.userId(), new BlockRequest(admin, null));
		flushClear();

		assertError(HttpStatus.BAD_REQUEST, CANNOT_ASSIGN,
				() -> directService.assign(dispatcher, s, cd1.driverId(), cd1.vehicleId()));
		assertUnchanged(s);
	}

	@Test
	void 차단_관계인_기사의_검토_중_지원서도_다른_기사_배차로_자동_거절된다() {
		long s = shipment();
		long a1 = app(s, d1);
		blockService.block(admin, new BlockRequest(d1.userId(), null));

		directService.assign(dispatcher, s, cd2.driverId(), cd2.vehicleId());
		flushClear();

		assertEquals("REJECTED", appStatus(a1));
		assertEquals(AUTO_REJECT, jdbc.queryForObject(
				"select rejection_reason from shipment_applications where shipment_application_id = ?", String.class,
				a1));
	}

	// ===== helpers =====

	private record Driver(long userId, long driverId, long vehicleId) {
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

	/** 실패 뒤: 요청 REQUESTED, 배차 · 이력 없음, 배차 · 선정 · 거절 알림 없음 */
	private void assertUnchanged(long shipmentId) {
		flushClear();
		assertEquals("REQUESTED", shipmentStatus(shipmentId));
		assertEquals(0, jdbc.queryForObject("select count(*) from shipment_assignments where shipment_id = ?",
				Integer.class, shipmentId));
		assertEquals(0, jdbc.queryForObject("select count(*) from shipment_status_histories where shipment_id = ?",
				Integer.class, shipmentId));
		assertEquals(0, jdbc.queryForObject("select count(*) from notifications where shipment_id = ?", Integer.class,
				shipmentId));
	}

	private List<Long> applicantIds(long shipmentId) {
		return reviewService.getApplicants(dispatcher, shipmentId, null).stream()
				.map(i -> i.application().shipmentApplicationId()).toList();
	}

	private List<Long> assignableIds(long shipmentId) {
		return directService.getAssignableDrivers(dispatcher, shipmentId).stream()
				.map(AssignableDriverItem::driverId).toList();
	}

	private String appStatus(long applicationId) {
		return jdbc.queryForObject("select status from shipment_applications where shipment_application_id = ?",
				String.class, applicationId);
	}

	private String shipmentStatus(long shipmentId) {
		return jdbc.queryForObject("select status from shipments where shipment_id = ?", String.class, shipmentId);
	}

	/** 지원 시각이 만든 순서대로 (목록 정렬 = PENDING 먼저 → 지원 시각 → 번호) */
	private long app(long shipmentId, Driver d) {
		return jdbc.queryForObject("""
				insert into shipment_applications (shipment_id, driver_id, status, applied_at)
				values (?, ?, 'PENDING', ?) returning shipment_application_id""", Long.class, shipmentId, d.driverId(),
				now().minusHours(2).plusMinutes(SEQ.incrementAndGet()));
	}

	/** 다른 요청에 지원했다가 거절된 기록 → 화주(admin)와 운송으로 엮인 적 있는 사이 */
	private void pastRejectedApp(Driver d) {
		jdbc.update("""
				insert into shipment_applications (shipment_id, driver_id, status, applied_at)
				values (?, ?, 'REJECTED', ?)""", shipment(), d.driverId(), now().minusDays(1));
	}

	@Test
	void 운송으로_엮인_적_없는_회원은_차단할_수_없고_없는_회원과_같은_404() {
		long s = shipment();
		app(s, d1);
		// d2 는 이 화주와 엮인 적 없음
		assertError(HttpStatus.NOT_FOUND, "회원을 찾을 수 없습니다.",
				() -> blockService.block(admin, new BlockRequest(d2.userId(), null)));
		assertError(HttpStatus.NOT_FOUND, "회원을 찾을 수 없습니다.",
				() -> blockService.block(d2.userId(), new BlockRequest(admin, null)));
		// 같은 회사 담당자라도 운송으로 엮인 적 없으면 같음
		assertError(HttpStatus.NOT_FOUND, "회원을 찾을 수 없습니다.",
				() -> blockService.block(admin, new BlockRequest(dispatcher, null)));
		assertEquals(0, jdbc.queryForObject("select count(*) from user_blocks where blocker_user_id in (?, ?)",
				Integer.class, admin, d2.userId()));

		// 지원한 기사(d1)와는 양쪽 다 차단 가능
		blockService.block(admin, new BlockRequest(d1.userId(), null));
		blockService.release(admin, d1.userId());
		blockService.block(d1.userId(), new BlockRequest(admin, null));
	}

	private long driverUser(String prefix) {
		int n = SEQ.incrementAndGet();
		return jdbc.queryForObject("""
				insert into users (email, password_hash, name, phone, phone_verified_at, is_driver, terms_agreed_at, terms_version,
				                   privacy_agreed_at, privacy_version, created_at)
				select ?, password_hash, ?, phone, phone_verified_at, true, terms_agreed_at, terms_version, privacy_agreed_at, privacy_version, localtimestamp
				from users where email = 'choi@test.com'
				returning user_id""", Long.class, "p6b3-" + n + "-" + UUID.randomUUID() + "@test.com",
				String.format("%s%05d", prefix, n)); // 이름순 = 만든 순
	}

	private long driverRow(long userId) {
		int n = SEQ.incrementAndGet();
		return jdbc.queryForObject("""
				insert into drivers (user_id, main_location, license_number, license_expiry_date, freight_certificate_number,
				                     operates_independently, verification_status, verified_at, is_drivable, created_at)
				values (?, '경기', ?, ?, ?, false, 'APPROVED', localtimestamp, true, localtimestamp)
				returning driver_id""", Long.class, userId, "P6B3-LIC-" + n + "-" + userId,
				LocalDate.now(SEOUL).plusYears(3), "P6B3-CERT-" + n + "-" + userId);
	}

	/** 소속 없는 기사 + 본인 5톤 CARGO */
	private Driver outsideDriver() {
		long userId = driverUser("차단기사");
		long driverId = driverRow(userId);
		long v = jdbc.queryForObject("""
				insert into vehicles (owner_type, owner_user_id, plate_number, vehicle_type, tonnage, has_lift,
				                      verification_status, verified_at, status, created_at)
				values ('USER', ?, ?, 'CARGO', ?, false, 'APPROVED', localtimestamp, 'AVAILABLE', localtimestamp)
				returning vehicle_id""", Long.class, userId, "P6B3차" + SEQ.incrementAndGet(), FIVE);
		return new Driver(userId, driverId, v);
	}

	/** 이 회사 DRIVER 소속 기사(직영) + 회사 명의 5톤 차를 그 기사에게 배정 */
	private Driver companyDriver() {
		long userId = driverUser("소속기사");
		long driverId = driverRow(userId);
		Long memberId = jdbc.queryForObject("""
				insert into company_members (user_id, company_id, affiliation_type, status, requested_at, approved_at, joined_at)
				values (?, ?, 'DIRECT', 'ACTIVE', localtimestamp, localtimestamp, localtimestamp)
				returning company_member_id""", Long.class, userId, company);
		jdbc.update("insert into company_member_roles (company_member_id, role) values (?, 'DRIVER')", memberId);
		Long v = jdbc.queryForObject("""
				insert into vehicles (owner_type, owner_company_id, plate_number, vehicle_type, tonnage, has_lift,
				                      verification_status, verified_at, status, created_at)
				values ('COMPANY', ?, ?, 'CARGO', ?, false, 'APPROVED', localtimestamp, 'AVAILABLE', localtimestamp)
				returning vehicle_id""", Long.class, company, "P6B3회사차" + SEQ.incrementAndGet(), FIVE);
		jdbc.update("""
				insert into vehicle_assignments (vehicle_id, driver_id, company_member_id, assigned_at)
				values (?, ?, ?, localtimestamp)""", v, driverId, memberId);
		return new Driver(userId, driverId, v);
	}

	/** 이 회사의 ACTIVE 담당자 한 명 (역할 하나) → user_id */
	private long member(String role) {
		int n = SEQ.incrementAndGet();
		Long userId = jdbc.queryForObject("""
				insert into users (email, password_hash, name, phone, phone_verified_at, is_requester, terms_agreed_at, terms_version,
				                   privacy_agreed_at, privacy_version, created_at)
				select ?, password_hash, ?, phone, phone_verified_at, true, terms_agreed_at, terms_version, privacy_agreed_at, privacy_version, localtimestamp
				from users where email = 'hwaju@test.com'
				returning user_id""", Long.class, "p6b3-m" + n + "-" + UUID.randomUUID() + "@test.com", "담당자" + n);
		Long memberId = jdbc.queryForObject("""
				insert into company_members (user_id, company_id, status, requested_at, approved_at, joined_at)
				values (?, ?, 'ACTIVE', localtimestamp, localtimestamp, localtimestamp)
				returning company_member_id""", Long.class, userId, company);
		jdbc.update("insert into company_member_roles (company_member_id, role) values (?, ?)", memberId, role);
		return userId;
	}

	/** 시드① 행을 복사해 이 회사 요청으로 (보낸 사람 = admin, CARGO 5톤, 3일 뒤 상차, REQUESTED) */
	private long shipment() {
		String cols = String.join(", ", jdbc.queryForList("""
				select column_name from information_schema.columns
				where table_name = 'shipments' and column_name <> 'shipment_id' order by ordinal_position""",
				String.class));
		Long id = jdbc.queryForObject("insert into shipments (" + cols + ") select " + cols
				+ " from shipments where title like '[시드①]%' returning shipment_id", Long.class);
		LocalDateTime pickupAt = now().plusDays(3);
		LocalDateTime requestedAt = pickupAt.minusDays(1);
		jdbc.update("""
				update shipments set title = ?, status = 'REQUESTED', pickup_at = ?, requested_at = ?,
				       excluded_cargo_confirmed_at = ?, updated_at = null, delivery_at = null, delivery_due_at = null,
				       group_id = null, required_vehicle_type = 'CARGO', required_tonnage = 5.00, requires_lift = false,
				       request_type = 'COMPANY', sender_company_id = ?, sender_user_id = ?, created_by_user_id = ?
				where shipment_id = ?""", "[P6B3] " + id, pickupAt, requestedAt, requestedAt, company, admin, admin, id);
		return id;
	}
}
