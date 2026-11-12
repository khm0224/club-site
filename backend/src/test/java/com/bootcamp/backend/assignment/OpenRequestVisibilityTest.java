package com.bootcamp.backend.assignment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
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
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.dto.OpenShipmentListItem;
import com.bootcamp.backend.assignment.service.AcceptService;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * P3-1 기사 공개 목록 · 상세 (M1 · M5 · group_id 묶음).
 * 트랜잭션 안에서 SQL 로 기사 · 차량 · 요청을 만들고 끝나면 되돌림 → 시드 개수를 세는 다른 테스트에 영향 없음.
 * 실제 Clock 빈(서울) 기준. 목록은 latest(번호 큰 순) 첫 쪽 50건 = 방금 만든 행이 맨 앞.
 */
@Transactional
class OpenRequestVisibilityTest extends Ver18SpringTest {

	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	private static final BigDecimal FIVE = new BigDecimal("5.00");
	private static final AtomicInteger SEQ = new AtomicInteger();

	@Autowired
	JdbcTemplate jdbc;
	@Autowired
	AcceptService acceptService;

	private DriverRef me;
	private long myVehicle;

	@BeforeEach
	void setUp() {
		me = driver();
		myVehicle = vehicle(me);
	}

	// ===== M1: 목록 =====

	@Test
	void 상차_시각이_지난_요청은_목록에_없고_상세는_404() {
		long passed = shipment(now().minusHours(2), "REQUESTED");
		long open = shipment(now().plusDays(3), "REQUESTED");

		List<Long> ids = openIds();
		assertFalse(ids.contains(passed));
		assertTrue(ids.contains(open));

		assertNotFound(passed);
		assertEquals(open, acceptService.getOpenDetail(me.userId(), open).shipment().shipmentId());
	}

	@Test
	void 단독_요청은_묶음_칸이_비어_있다() {
		long open = shipment(now().plusDays(3), "REQUESTED");
		OpenShipmentListItem item = item(open);
		assertNull(item.groupTotal());
		assertNull(item.groupRemaining());
	}

	// ===== group_id 묶음 =====

	@Test
	void 묶음은_한_줄로_전체와_남은_대수를_보여준다() {
		UUID g = UUID.randomUUID();
		long assigned = grouped(shipment(now().plusDays(3), "ASSIGNED"), g);
		long passed = grouped(shipment(now().minusHours(2), "REQUESTED"), g);
		long open = grouped(shipment(now().plusDays(3), "REQUESTED"), g);

		List<Long> ids = openIds();
		assertFalse(ids.contains(assigned));
		assertFalse(ids.contains(passed));
		assertEquals(1, ids.stream().filter(id -> id == open).count());

		OpenShipmentListItem item = item(open);
		assertEquals(3, item.groupTotal());
		assertEquals(1, item.groupRemaining());
	}

	@Test
	void 남은_행이_여럿이면_가장_작은_번호_하나만_보이고_취소는_전체에서_뺀다() {
		UUID g = UUID.randomUUID();
		long first = grouped(shipment(now().plusDays(3), "REQUESTED"), g);
		long second = grouped(shipment(now().plusDays(3), "REQUESTED"), g);
		grouped(shipment(now().plusDays(3), "CANCELLED"), g);

		List<Long> ids = openIds();
		assertTrue(ids.contains(first));
		assertFalse(ids.contains(second));

		OpenShipmentListItem item = item(first);
		assertEquals(2, item.groupTotal());
		assertEquals(2, item.groupRemaining());
		// 묶음 줄의 상세 = 남은 행 하나
		assertEquals(first, acceptService.getOpenDetail(me.userId(), first).shipment().shipmentId());
	}

	// ===== M5: 상세 =====

	@Test
	void 다른_기사에게_배차된_운송은_404() {
		DriverRef other = driver();
		long s = shipment(now().plusDays(3), "ASSIGNED");
		booking(s, other, vehicle(other), "ACCEPTED");
		assertNotFound(s);
	}

	@Test
	void 내가_배차받은_운송은_200_수락은_막힘() {
		long s = shipment(now().plusDays(3), "ASSIGNED");
		booking(s, me, myVehicle, "ACCEPTED");
		var detail = acceptService.getOpenDetail(me.userId(), s);
		assertEquals(s, detail.shipment().shipmentId());
		assertFalse(detail.eligibility().canApply());
		assertEquals("내가 배차받은 운송입니다.", detail.eligibility().blockedReason());
	}

	@Test
	void 내_배차가_취소_거절이면_404() {
		long cancelled = shipment(now().plusDays(3), "CANCELLED");
		booking(cancelled, me, myVehicle, "CANCELLED");
		long rejected = shipment(now().plusDays(4), "CANCELLED");
		booking(rejected, me, myVehicle, "REJECTED");
		assertNotFound(cancelled);
		assertNotFound(rejected);
	}

	@Test
	void 완료된_내_운송도_볼_수_있다() {
		long s = shipment(now().minusDays(2), "COMPLETED");
		booking(s, me, myVehicle, "COMPLETED");
		assertEquals(s, acceptService.getOpenDetail(me.userId(), s).shipment().shipmentId());
	}

	@Test
	void 없는_번호도_같은_404() {
		assertNotFound(Long.MAX_VALUE);
	}

	// ===== helpers =====

	private record DriverRef(long userId, long driverId) {
	}

	private static LocalDateTime now() {
		return LocalDateTime.now(SEOUL).truncatedTo(ChronoUnit.MINUTES);
	}

	private List<Long> openIds() {
		return acceptService.getOpenList("latest", 1, 50).getContent().stream()
				.map(i -> i.item().shipment().shipmentId()).toList();
	}

	private OpenShipmentListItem item(long shipmentId) {
		return acceptService.getOpenList("latest", 1, 50).getContent().stream()
				.filter(i -> i.item().shipment().shipmentId() == shipmentId).findFirst()
				.orElseThrow(() -> new AssertionError("목록에 없음: " + shipmentId));
	}

	private void assertNotFound(long shipmentId) {
		BusinessException e = assertThrows(BusinessException.class,
				() -> acceptService.getOpenDetail(me.userId(), shipmentId));
		assertEquals(HttpStatus.NOT_FOUND, e.getStatus());
		assertEquals("요청을 찾을 수 없습니다.", e.getMessage());
	}

	private DriverRef driver() {
		int n = SEQ.incrementAndGet();
		Long userId = jdbc.queryForObject("""
				insert into users (email, password_hash, name, phone, phone_verified_at, is_driver, terms_agreed_at, terms_version,
				                   privacy_agreed_at, privacy_version, created_at)
				select ?, password_hash, ?, phone, phone_verified_at, true, terms_agreed_at, terms_version, privacy_agreed_at, privacy_version, localtimestamp
				from users where email = 'choi@test.com'
				returning user_id""", Long.class, "p31-" + n + "@test.com", "기사" + n);
		Long driverId = jdbc.queryForObject("""
				insert into drivers (user_id, main_location, license_number, license_expiry_date, freight_certificate_number,
				                     operates_independently, verification_status, verified_at, is_drivable, created_at)
				values (?, '경기', ?, ?, ?, false, 'APPROVED', localtimestamp, true, localtimestamp)
				returning driver_id""", Long.class, userId, "P31-LIC-" + n, LocalDate.now(SEOUL).plusYears(3),
				"P31-CERT-" + n);
		return new DriverRef(userId, driverId);
	}

	private long vehicle(DriverRef owner) {
		return jdbc.queryForObject("""
				insert into vehicles (owner_type, owner_user_id, plate_number, vehicle_type, tonnage, has_lift,
				                      verification_status, verified_at, status, created_at)
				values ('USER', ?, ?, 'CARGO', ?, false, 'APPROVED', localtimestamp, 'AVAILABLE', localtimestamp)
				returning vehicle_id""", Long.class, owner.userId(), "P31차" + SEQ.incrementAndGet(), FIVE);
	}

	/** 시드① 행을 복사해 상차 시각 · 상태만 바꾼 요청. requested_at = 상차 하루 전 */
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
				where shipment_id = ?""", "[P31] " + id, status, pickupAt, requestedAt, requestedAt, id);
		return id;
	}

	private long grouped(long shipmentId, UUID groupId) {
		jdbc.update("update shipments set group_id = ? where shipment_id = ?", groupId, shipmentId);
		return shipmentId;
	}

	private void booking(long shipmentId, DriverRef d, long vehicleId, String status) {
		jdbc.update("""
				insert into shipment_assignments (shipment_id, driver_id, vehicle_id, assigned_by_user_id, status, assigned_at)
				select ?, ?, ?, ?, ?, requested_at from shipments where shipment_id = ?""",
				shipmentId, d.driverId(), vehicleId, d.userId(), status, shipmentId);
	}
}
