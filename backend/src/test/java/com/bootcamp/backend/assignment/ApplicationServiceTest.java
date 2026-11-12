package com.bootcamp.backend.assignment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.math.BigDecimal;
import java.sql.SQLException;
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
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import com.bootcamp.backend.assignment.dto.ApplicationResponse;
import com.bootcamp.backend.assignment.dto.ApplyRequest;
import com.bootcamp.backend.assignment.dto.MyApplicationItem;
import com.bootcamp.backend.assignment.entity.ShipmentApplicationStatus;
import com.bootcamp.backend.assignment.service.AcceptService;
import com.bootcamp.backend.assignment.service.ApplicationService;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.support.Ver18Database;
import com.bootcamp.backend.support.Ver18SpringTest;

import jakarta.persistence.EntityManager;

/**
 * P3-3 지원 · 철회 · 내 지원 목록 (+ 상세의 myApplication).
 * 트랜잭션 안에서 SQL 로 기사 · 차량 · 요청을 만들고 끝나면 되돌림 (OpenRequestVisibilityTest 와 같은 방식). 실제 Clock 빈.
 */
@Transactional
class ApplicationServiceTest extends Ver18SpringTest {

	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	private static final BigDecimal FIVE = new BigDecimal("5.00");
	private static final AtomicInteger SEQ = new AtomicInteger();
	private static final String DUPLICATE = "이미 지원한 요청입니다.";
	private static final String NOT_FOUND = "요청을 찾을 수 없습니다.";

	@Autowired
	JdbcTemplate jdbc;
	@Autowired
	EntityManager em;
	@Autowired
	ApplicationService applicationService;
	@Autowired
	AcceptService acceptService;
	@Autowired
	PlatformTransactionManager txManager;

	private DriverRef me;
	private long myVehicle;

	@BeforeEach
	void setUp() {
		me = driver(LocalDate.now(SEOUL).plusYears(3));
		myVehicle = vehicle(me);
	}

	// ===== 지원 =====

	@Test
	void 지원하면_PENDING_새_행_차량_없음_화주에게_알림() {
		long s = shipment(now().plusDays(3), "REQUESTED");

		ApplicationResponse r = apply(s, null, "  내일 오전 가능합니다  ");

		assertEquals(s, r.shipmentId());
		assertEquals(ShipmentApplicationStatus.PENDING, r.status());
		assertEquals("검토 중", r.statusLabel());
		assertNull(r.vehicleId());
		assertNull(r.plateNumber());
		assertEquals("내일 오전 가능합니다", r.message());
		assertNotNull(r.appliedAt());
		assertNull(r.withdrawnAt());
		assertEquals("PENDING", appStatus(r.shipmentApplicationId()));
		assertNull(jdbc.queryForObject("select vehicle_id from shipment_applications where shipment_application_id = ?",
				Long.class, r.shipmentApplicationId()));

		List<String> bodies = jdbc.queryForList("""
				select n.title || '|' || n.body from notifications n join shipments s on s.shipment_id = n.shipment_id
				where n.shipment_id = ? and n.type = 'APPLICATION_RECEIVED' and n.user_id = s.sender_user_id""",
				String.class, s);
		assertEquals(List.of("새 지원이 도착했습니다|" + me.name() + " 기사님이 [[P33] " + s + "]에 지원했습니다."), bodies);
	}

	@Test
	void 제목이_없으면_알림에_경로를_쓴다() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		jdbc.update("update shipments set title = null where shipment_id = ?", s);

		apply(s, null, null);

		assertEquals(me.name() + " 기사님이 [경기 평택시 → 서울 성동구]에 지원했습니다.", jdbc.queryForObject(
				"select body from notifications where shipment_id = ? and type = 'APPLICATION_RECEIVED'", String.class,
				s));
	}

	@Test
	void 빈_메시지는_null_500자_넘으면_400() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		BusinessException e = assertThrows(BusinessException.class, () -> apply(s, null, "가".repeat(501)));
		assertEquals(HttpStatus.BAD_REQUEST, e.getStatus());
		assertEquals("전달할 내용은 500자까지 쓸 수 있습니다.", e.getMessage());
		assertEquals(0, applicationCount(s, me));

		assertNull(apply(s, null, "   ").message());
	}

	@Test
	void 내_차를_지정하면_저장된다() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		ApplicationResponse r = apply(s, myVehicle, null);
		assertEquals(myVehicle, r.vehicleId());
		assertNotNull(r.plateNumber());
	}

	@Test
	void 남의_차를_지정하면_P3_2_차량_메시지() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long othersCar = vehicle(driver(LocalDate.now(SEOUL).plusYears(3)));
		BusinessException e = assertThrows(BusinessException.class, () -> apply(s, othersCar, null));
		assertEquals(HttpStatus.BAD_REQUEST, e.getStatus());
		assertEquals("요청 조건에 맞는 승인된 운행 가능 차량이 없습니다.", e.getMessage());
	}

	@Test
	void 면허_만료면_그_메시지_행도_알림도_없다() {
		DriverRef expired = driver(LocalDate.now(SEOUL).minusDays(1));
		vehicle(expired);
		long s = shipment(now().plusDays(3), "REQUESTED");

		BusinessException e = assertThrows(BusinessException.class,
				() -> applicationService.apply(expired.userId(), s, new ApplyRequest(null, null)));
		assertEquals("면허 유효기간이 지났습니다. 면허 정보를 갱신해 주세요.", e.getMessage());
		assertEquals(0, applicationCount(s, expired));
		assertEquals(0, jdbc.queryForObject("select count(*) from notifications where shipment_id = ?", Integer.class, s));
	}

	@Test
	void 진행_중_지원서가_있으면_409_철회_뒤_재지원은_새_행() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		ApplicationResponse first = apply(s, null, null);

		BusinessException e = assertThrows(BusinessException.class, () -> apply(s, null, null));
		assertEquals(HttpStatus.CONFLICT, e.getStatus());
		assertEquals(DUPLICATE, e.getMessage());

		applicationService.withdraw(me.userId(), first.shipmentApplicationId());
		ApplicationResponse second = apply(s, null, null);

		assertNotEquals(first.shipmentApplicationId(), second.shipmentApplicationId());
		assertEquals("WITHDRAWN", appStatus(first.shipmentApplicationId()));
		assertEquals("PENDING", appStatus(second.shipmentApplicationId()));
		assertEquals(2, applicationCount(s, me));
	}

	@Test
	void 지난_지원이_10건이면_400() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		pastApplications(s, 10);
		BusinessException e = assertThrows(BusinessException.class, () -> apply(s, null, null));
		assertEquals(HttpStatus.BAD_REQUEST, e.getStatus());
		assertEquals("이 요청에는 더 지원할 수 없습니다.", e.getMessage());
	}

	@Test
	void 지난_지원이_9건이면_지원된다() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		pastApplications(s, 9);
		assertEquals(ShipmentApplicationStatus.PENDING, apply(s, null, null).status());
		assertEquals(10, applicationCount(s, me));
	}

	@Test
	void 묶음은_어느_행으로_지원해도_남은_가장_작은_행에_들어가고_같은_묶음_재지원은_409() {
		UUID g = UUID.randomUUID();
		long assigned = grouped(shipment(now().plusDays(3), "ASSIGNED"), g);
		long lowestOpen = grouped(shipment(now().plusDays(3), "REQUESTED"), g);
		long other = grouped(shipment(now().plusDays(3), "REQUESTED"), g);

		ApplicationResponse r = apply(other, null, null);
		assertEquals(lowestOpen, r.shipmentId());

		BusinessException e = assertThrows(BusinessException.class, () -> apply(assigned, null, null));
		assertEquals(HttpStatus.CONFLICT, e.getStatus());
		assertEquals(DUPLICATE, e.getMessage());

		// 같은 묶음의 다른 행(직접 그 행에 진행 중 지원이 있는 것처럼)도 막힘: 내 지원은 lowestOpen 에만 있음
		jdbc.update("update shipments set status = 'ASSIGNED' where shipment_id = ?", lowestOpen);
		BusinessException e2 = assertThrows(BusinessException.class, () -> apply(other, null, null));
		assertEquals(DUPLICATE, e2.getMessage());
	}

	@Test
	void 공개가_아니면_404() {
		long assigned = shipment(now().plusDays(3), "ASSIGNED");
		long passed = shipment(now().minusHours(2), "REQUESTED");
		for (long id : new long[] { assigned, passed, Long.MAX_VALUE }) {
			BusinessException e = assertThrows(BusinessException.class, () -> apply(id, null, null));
			assertEquals(HttpStatus.NOT_FOUND, e.getStatus());
			assertEquals(NOT_FOUND, e.getMessage());
		}
	}

	/**
	 * 잠금 모드 확인: 테스트 트랜잭션 밖에서 (다른 연결이 행을 봐야 하므로) 요청 · 기사를 커밋해 두고,
	 * 지원 트랜잭션을 열어 둔 채 다른 연결로 FOR SHARE NOWAIT(통과) · FOR UPDATE NOWAIT(55P03) 를 시도. 끝나면 지움
	 */
	@Test
	@Transactional(propagation = Propagation.NOT_SUPPORTED)
	void 지원_중에는_요청_행이_공유_잠금이라_다른_지원자는_통과_선정은_대기() {
		DriverRef d = driver(LocalDate.now(SEOUL).plusYears(3));
		long v = vehicle(d);
		long s = shipment(now().plusDays(3), "REQUESTED");
		try {
			new TransactionTemplate(txManager).executeWithoutResult(tx -> {
				applicationService.apply(d.userId(), s, new ApplyRequest(null, null));
				try (var other = Ver18Database.get().getPostgresDatabase().getConnection();
						var st = other.createStatement()) {
					other.setAutoCommit(false);
					st.execute("select 1 from shipments where shipment_id = " + s + " for share nowait"); // 지원자끼리 OK
					other.rollback();
					SQLException e = assertThrows(SQLException.class,
							() -> st.execute("select 1 from shipments where shipment_id = " + s + " for update nowait"));
					assertEquals("55P03", e.getSQLState()); // lock_not_available → 선정(FOR UPDATE)은 기다림
					other.rollback();
				} catch (SQLException e) {
					throw new IllegalStateException(e);
				}
				tx.setRollbackOnly();
			});
		} finally {
			jdbc.update("delete from shipments where shipment_id = ?", s);
			// setUp 의 me · myVehicle 도 이 메서드에서는 커밋됨 → 같이 지움
			for (var ref : List.of(new long[] { v, d.driverId(), d.userId() },
					new long[] { myVehicle, me.driverId(), me.userId() })) {
				jdbc.update("delete from vehicles where vehicle_id = ?", ref[0]);
				jdbc.update("delete from drivers where driver_id = ?", ref[1]);
				jdbc.update("delete from users where user_id = ?", ref[2]);
			}
		}
	}

	// ===== 철회 =====

	@Test
	void 내_검토_중_지원서를_철회하면_WITHDRAWN_과_시각() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long id = apply(s, null, null).shipmentApplicationId();

		ApplicationResponse r = applicationService.withdraw(me.userId(), id);

		assertEquals(ShipmentApplicationStatus.WITHDRAWN, r.status());
		assertNotNull(r.withdrawnAt());
		em.flush();
		assertEquals("WITHDRAWN", appStatus(id));
		assertNotNull(jdbc.queryForObject(
				"select withdrawn_at from shipment_applications where shipment_application_id = ?", LocalDateTime.class,
				id));
	}

	@Test
	void 선정된_지원서는_철회_409() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long id = insertApplication(s, me, "SELECTED", now().minusHours(1));
		BusinessException e = assertThrows(BusinessException.class, () -> applicationService.withdraw(me.userId(), id));
		assertEquals(HttpStatus.CONFLICT, e.getStatus());
		assertEquals("검토 중인 지원서만 철회할 수 있습니다.", e.getMessage());
	}

	@Test
	void 남의_지원서는_404() {
		DriverRef other = driver(LocalDate.now(SEOUL).plusYears(3));
		long s = shipment(now().plusDays(3), "REQUESTED");
		long id = insertApplication(s, other, "PENDING", now().minusHours(1));
		BusinessException e = assertThrows(BusinessException.class, () -> applicationService.withdraw(me.userId(), id));
		assertEquals(HttpStatus.NOT_FOUND, e.getStatus());
		assertEquals("지원서를 찾을 수 없습니다.", e.getMessage());
		assertEquals("PENDING", appStatus(id));
	}

	// ===== 상세 =====

	@Test
	void 상세에_내_지원서와_지원_불가_이유() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		var before = acceptService.getOpenDetail(me.userId(), s);
		assertNull(before.myApplication());

		long id = apply(s, null, null).shipmentApplicationId();
		var detail = acceptService.getOpenDetail(me.userId(), s);

		assertEquals(id, detail.myApplication().shipmentApplicationId());
		assertEquals(ShipmentApplicationStatus.PENDING, detail.myApplication().status());
		assertEquals("검토 중", detail.myApplication().statusLabel());
		assertFalse(detail.eligibility().canApply());
		assertEquals(DUPLICATE, detail.eligibility().blockedReason());
	}

	@Test
	void 묶음의_다른_행_상세에도_내_지원서가_보인다() {
		UUID g = UUID.randomUUID();
		long first = grouped(shipment(now().plusDays(3), "REQUESTED"), g);
		long second = grouped(shipment(now().plusDays(3), "REQUESTED"), g);
		long id = apply(first, null, null).shipmentApplicationId();

		var detail = acceptService.getOpenDetail(me.userId(), second);
		assertEquals(id, detail.myApplication().shipmentApplicationId());
		assertFalse(detail.eligibility().canApply());
	}

	// ===== 내 지원 목록 =====

	@Test
	void 내_지원_목록은_내_것만_최신순_상태로_거른다() {
		DriverRef other = driver(LocalDate.now(SEOUL).plusYears(3));
		long s1 = shipment(now().plusDays(3), "REQUESTED");
		long s2 = shipment(now().plusDays(4), "REQUESTED");
		long older = insertApplication(s1, me, "WITHDRAWN", now().minusHours(5));
		long newer = insertApplication(s2, me, "PENDING", now().minusHours(1));
		insertApplication(s1, other, "PENDING", now().minusMinutes(5));

		List<MyApplicationItem> all = applicationService.getMine(me.userId(), null, 1, 12).getContent();
		assertEquals(List.of(newer, older), all.stream().map(i -> i.application().shipmentApplicationId()).toList());
		MyApplicationItem top = all.get(0);
		assertEquals(s2, top.shipment().shipmentId());
		assertEquals("경기", top.shipment().pickupSido());
		assertEquals("성동구", top.shipment().deliverySigungu());
		assertEquals(0, FIVE.compareTo(top.shipment().requiredTonnage()));

		List<MyApplicationItem> pending = applicationService
				.getMine(me.userId(), ShipmentApplicationStatus.PENDING, 1, 12).getContent();
		assertEquals(List.of(newer), pending.stream().map(i -> i.application().shipmentApplicationId()).toList());
	}

	// ===== helpers =====

	private record DriverRef(long userId, long driverId, String name) {
	}

	private static LocalDateTime now() {
		return LocalDateTime.now(SEOUL).truncatedTo(ChronoUnit.MINUTES);
	}

	private ApplicationResponse apply(long shipmentId, Long vehicleId, String message) {
		ApplicationResponse r = applicationService.apply(me.userId(), shipmentId, new ApplyRequest(vehicleId, message));
		em.flush();
		return r;
	}

	private String appStatus(long applicationId) {
		return jdbc.queryForObject("select status from shipment_applications where shipment_application_id = ?",
				String.class, applicationId);
	}

	private int applicationCount(long shipmentId, DriverRef d) {
		return jdbc.queryForObject("select count(*) from shipment_applications where shipment_id = ? and driver_id = ?",
				Integer.class, shipmentId, d.driverId());
	}

	/** 진행 중이 아닌 지난 지원서 n건 (철회 · 거절 · 취소를 돌아가며) */
	private void pastApplications(long shipmentId, int n) {
		String[] statuses = { "WITHDRAWN", "REJECTED", "CANCELLED" };
		for (int i = 0; i < n; i++) {
			insertApplication(shipmentId, me, statuses[i % 3], now().minusHours(20 - i));
		}
	}

	/** DB 규칙에 맞춘 지원서 한 행: SELECTED · CANCELLED 는 차량, WITHDRAWN · CANCELLED 는 시각 */
	private long insertApplication(long shipmentId, DriverRef d, String status, LocalDateTime appliedAt) {
		Long vehicleId = "SELECTED".equals(status) || "CANCELLED".equals(status)
				? (d.equals(me) ? myVehicle : vehicle(d)) : null;
		LocalDateTime later = appliedAt.plusMinutes(10);
		return jdbc.queryForObject("""
				insert into shipment_applications (shipment_id, driver_id, vehicle_id, status, applied_at, withdrawn_at, cancelled_at)
				values (?, ?, ?, ?, ?, ?, ?) returning shipment_application_id""", Long.class, shipmentId,
				d.driverId(), vehicleId, status, appliedAt, "WITHDRAWN".equals(status) ? later : null,
				"CANCELLED".equals(status) ? later : null);
	}

	private DriverRef driver(LocalDate licenseExpiry) {
		int n = SEQ.incrementAndGet();
		String name = "지원기사" + n;
		Long userId = jdbc.queryForObject("""
				insert into users (email, password_hash, name, phone, phone_verified_at, is_driver, terms_agreed_at, terms_version,
				                   privacy_agreed_at, privacy_version, created_at)
				select ?, password_hash, ?, phone, phone_verified_at, true, terms_agreed_at, terms_version, privacy_agreed_at, privacy_version, localtimestamp
				from users where email = 'choi@test.com'
				returning user_id""", Long.class, "p33-" + n + "@test.com", name);
		Long driverId = jdbc.queryForObject("""
				insert into drivers (user_id, main_location, license_number, license_expiry_date, freight_certificate_number,
				                     operates_independently, verification_status, verified_at, is_drivable, created_at)
				values (?, '경기', ?, ?, ?, false, 'APPROVED', localtimestamp, true, localtimestamp)
				returning driver_id""", Long.class, userId, "P33-LIC-" + n, licenseExpiry, "P33-CERT-" + n);
		return new DriverRef(userId, driverId, name);
	}

	private long vehicle(DriverRef owner) {
		return jdbc.queryForObject("""
				insert into vehicles (owner_type, owner_user_id, plate_number, vehicle_type, tonnage, has_lift,
				                      verification_status, verified_at, status, created_at)
				values ('USER', ?, ?, 'CARGO', ?, false, 'APPROVED', localtimestamp, 'AVAILABLE', localtimestamp)
				returning vehicle_id""", Long.class, owner.userId(), "P33차" + SEQ.incrementAndGet(), FIVE);
	}

	/** 시드① 행을 복사해 상차 시각 · 상태만 바꾼 요청 (CARGO 5톤). requested_at = 상차 하루 전 */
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
				where shipment_id = ?""", "[P33] " + id, status, pickupAt, requestedAt, requestedAt, id);
		return id;
	}

	private long grouped(long shipmentId, UUID groupId) {
		jdbc.update("update shipments set group_id = ? where shipment_id = ?", groupId, shipmentId);
		return shipmentId;
	}
}
