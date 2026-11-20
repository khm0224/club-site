package com.bootcamp.backend.assignment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.dto.OpenShipmentDetail;
import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;
import com.bootcamp.backend.assignment.service.AcceptService;
import com.bootcamp.backend.assignment.service.AssignmentCreator;
import com.bootcamp.backend.assignment.service.AssignmentDecisionService;
import com.bootcamp.backend.assignment.service.EligibilityResult;
import com.bootcamp.backend.assignment.service.EligibilityService;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.report.service.SanctionService;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.repository.ShipmentRepository;
import com.bootcamp.backend.support.TestAssignments;
import com.bootcamp.backend.support.Ver18SpringTest;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.repository.DriverRepository;
import com.bootcamp.backend.vehicle.repository.VehicleRepository;

import jakarta.persistence.EntityManager;
import tools.jackson.databind.json.JsonMapper;

/**
 * P3-2 수락 조건 검사 (M1 · M2 · M4 · 차종 · 차량 이중 배차).
 * 각 테스트는 트랜잭션 안에서 SQL 로 기사 · 차량 · 요청을 만들고 끝나면 되돌림 → 시드 개수를 세는 다른 테스트에 영향 없음.
 * 시각 검사는 고정 시계(2030-11-10 09:00 서울)로 만든 EligibilityService 로, 배차 수락(P3-5) · 상세는 실제 Clock 빈으로.
 */
@Transactional
class EligibilityServiceTest extends Ver18SpringTest {

	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	private static final LocalDateTime NOW = LocalDateTime.of(2030, 11, 10, 9, 0);
	private static final LocalDateTime PICKUP = LocalDateTime.of(2030, 11, 12, 12, 0);
	private static final BigDecimal FIVE = new BigDecimal("5.00");
	private static final String VEHICLE_MSG = "요청 조건에 맞는 승인된 운행 가능 차량이 없습니다.";
	private static final String CARRIER_MSG = "운송 사업체가 폐업 · 정지 상태라 이 차로는 운송할 수 없습니다.";
	private static final AtomicInteger SEQ = new AtomicInteger();

	@Autowired
	JdbcTemplate jdbc;
	@Autowired
	EntityManager em;
	@Autowired
	ShipmentAssignmentRepository assignmentRepository;
	@Autowired
	VehicleRepository vehicleRepository;
	@Autowired
	ShipmentRepository shipmentRepository;
	@Autowired
	DriverRepository driverRepository;
	@Autowired
	AcceptService acceptService;
	@Autowired
	AssignmentDecisionService decisionService;
	@Autowired
	AssignmentCreator assignmentCreator;
	@Autowired
	JsonMapper jsonMapper;
	@Autowired
	SanctionService sanctionService;

	private EligibilityService service;
	private DriverRef me;
	private long myVehicle;

	@BeforeEach
	void setUp() {
		service = new EligibilityService(assignmentRepository, vehicleRepository, sanctionService,
				Clock.fixed(NOW.atZone(SEOUL).toInstant(), SEOUL),org.mockito.Mockito.mock(com.bootcamp.backend.vehicle.service.CompanyVehicleReservationService.class));
		me = driver(LocalDate.of(2031, 1, 1));
		myVehicle = vehicle(me, "CARGO", FIVE, false);
	}

	// ===== M1 =====

	@Test
	void 상차_시각이_지금이면_막히고_다른_조건보다_먼저_나온다() {
		expireLicense(me, NOW.toLocalDate().minusDays(1));
		long s = shipment(NOW, "REQUESTED");
		BusinessException e = blocked(s, null);
		assertEquals(HttpStatus.BAD_REQUEST, e.getStatus());
		assertEquals("상차 시각이 지난 요청입니다.", e.getMessage());
	}

	// ===== 기존 1차 검사 (메시지 · 코드 유지) =====

	@Test
	void 미인증_기사는_403_기존_메시지() {
		jdbc.update("update drivers set verification_status = 'NOT_APPROVED' where driver_id = ?", me.driverId());
		BusinessException e = blocked(shipment(PICKUP, "REQUESTED"), null);
		assertEquals(HttpStatus.FORBIDDEN, e.getStatus());
		assertEquals("기사 인증을 완료해야 요청을 수락할 수 있습니다.", e.getMessage());
	}

	@Test
	void 승인된_기사도_본인인증이_풀리면_403() {
		// 이름 · 연락처를 바꾸면 기사 승인은 그대로, 본인인증만 풀림 (P1-7)
		jdbc.update("update users set phone_verified_at = null where user_id = ?", me.userId());
		long s = shipment(PICKUP, "REQUESTED");
		BusinessException e = blocked(s, null);
		assertEquals(HttpStatus.FORBIDDEN, e.getStatus());
		assertEquals("이름이나 연락처가 바뀌어 본인인증을 다시 해야 요청을 수락할 수 있습니다.", e.getMessage());

		EligibilityResult r = service.evaluate(driver(me), shipmentEntity(s), null);
		assertFalse(r.verified(), "상세 화면의 인증 항목도 미완료");
	}

	@Test
	void 배차_가능_꺼짐은_400_기존_메시지() {
		jdbc.update("update drivers set is_drivable = false where driver_id = ?", me.driverId());
		BusinessException e = blocked(shipment(PICKUP, "REQUESTED"), null);
		assertEquals(HttpStatus.BAD_REQUEST, e.getStatus());
		assertEquals("배차 가능 상태를 켜야 수락할 수 있습니다.", e.getMessage());
	}

	// ===== M2 =====

	@Test
	void 면허가_어제_만료면_막힌다() {
		expireLicense(me, NOW.toLocalDate().minusDays(1));
		BusinessException e = blocked(shipment(PICKUP, "REQUESTED"), null);
		assertEquals(HttpStatus.BAD_REQUEST, e.getStatus());
		assertEquals("면허 유효기간이 지났습니다. 면허 정보를 갱신해 주세요.", e.getMessage());
	}

	@Test
	void 면허가_오늘_만료면_아직_유효() {
		expireLicense(me, NOW.toLocalDate());
		assertEquals(myVehicle, eligible(shipment(PICKUP, "REQUESTED"), null));
	}

	// ===== M4 건수 =====

	@Test
	void 진행_중_3건이면_막힌다() {
		long other = vehicle(me, "CARGO", FIVE, false);
		booking(me, other, PICKUP.plusDays(5), "PENDING");
		booking(me, other, PICKUP.plusDays(6), "ACCEPTED");
		booking(me, other, PICKUP.plusDays(7), "PICKED_UP");
		BusinessException e = blocked(shipment(PICKUP, "REQUESTED"), null);
		assertEquals(HttpStatus.BAD_REQUEST, e.getStatus());
		assertEquals("진행 중인 운송이 3건이라 더 수락할 수 없습니다.", e.getMessage());
	}

	@Test
	void 진행_중_2건과_하차_완료_1건이면_가능() {
		long other = vehicle(me, "CARGO", FIVE, false);
		booking(me, other, PICKUP.plusDays(5), "PENDING");
		booking(me, other, PICKUP.plusDays(6), "ACCEPTED");
		booking(me, other, PICKUP.plusDays(7), "DELIVERED");
		assertTrue(service.evaluate(driver(me), shipmentEntity(shipment(PICKUP, "REQUESTED")), null).eligible());
	}

	// ===== M4 일정 충돌 =====

	@Test
	void 기존_배차와_정확히_3시간이면_겹친다() {
		booking(me, vehicle(me, "CARGO", FIVE, false), PICKUP.minusHours(3), "ACCEPTED");
		BusinessException e = blocked(shipment(PICKUP, "REQUESTED"), null);
		assertEquals(HttpStatus.BAD_REQUEST, e.getStatus());
		assertEquals("11월 12일 9시 운송과 시간이 겹칩니다.", e.getMessage());
	}

	@Test
	void 기존_배차가_정확히_3시간_뒤여도_겹친다() {
		booking(me, vehicle(me, "CARGO", FIVE, false), PICKUP.plusHours(3), "ACCEPTED");
		assertEquals("11월 12일 15시 운송과 시간이 겹칩니다.", blocked(shipment(PICKUP, "REQUESTED"), null).getMessage());
	}

	@Test
	void 기존_배차와_3시간_1분이면_가능() {
		// 같은 트럭 → 기사 일정 · 차량 이중 배차 둘 다 3시간 1분 경계
		booking(me, myVehicle, PICKUP.minusHours(3).minusMinutes(1), "ACCEPTED");
		assertEquals(myVehicle, eligible(shipment(PICKUP, "REQUESTED"), null));
	}

	@Test
	void 분이_있으면_분까지_가장_이른_충돌_배차를_알려준다() {
		long other = vehicle(me, "CARGO", FIVE, false);
		booking(me, other, PICKUP.minusHours(2), "ACCEPTED");
		booking(me, other, LocalDateTime.of(2030, 11, 12, 9, 30), "PENDING");
		assertEquals("11월 12일 9시 30분 운송과 시간이 겹칩니다.",
				blocked(shipment(PICKUP, "REQUESTED"), null).getMessage());
	}

	@Test
	void 이_요청에_걸린_내_배차는_세지_않는다() {
		// P3-5 직접 배차 수락: 이 요청의 PENDING 배차가 자기 자신과 겹치거나 건수에 들어가면 안 됨
		long s = shipment(PICKUP, "ASSIGNED");
		bookingOn(s, me, myVehicle, "PENDING");
		assertEquals(myVehicle, eligible(s, myVehicle));
	}

	// ===== 차량 =====

	@Test
	void 지정한_차가_내_차가_아니면_차량_메시지() {
		DriverRef someone = driver(LocalDate.of(2031, 1, 1));
		long theirs = vehicle(someone, "CARGO", FIVE, false);
		BusinessException e = blocked(shipment(PICKUP, "REQUESTED"), theirs);
		assertEquals(HttpStatus.BAD_REQUEST, e.getStatus());
		assertEquals(VEHICLE_MSG, e.getMessage());
	}

	@Test
	void 지정한_차가_조건에_맞으면_그_차() {
		long second = vehicle(me, "CARGO", FIVE, false);
		assertEquals(second, eligible(shipment(PICKUP, "REQUESTED"), second));
		assertEquals(myVehicle, eligible(shipment(PICKUP, "REQUESTED"), myVehicle));
	}

	@Test
	void 조건에_맞는_차가_없으면_차량_메시지() {
		jdbc.update("update vehicles set vehicle_type = 'BOX' where vehicle_id = ?", myVehicle);
		assertEquals(VEHICLE_MSG, blocked(shipment(PICKUP, "REQUESTED"), null).getMessage());
	}

	@Test
	void 같은_트럭이_다른_기사로_2시간_뒤_배차돼_있으면_제외() {
		DriverRef someone = driver(LocalDate.of(2031, 1, 1));
		booking(someone, myVehicle, PICKUP.plusHours(2), "ACCEPTED");
		assertEquals(VEHICLE_MSG, blocked(shipment(PICKUP, "REQUESTED"), null).getMessage());
	}

	@Test
	void 같은_트럭이_다른_기사로_3시간_1분_뒤면_가능() {
		DriverRef someone = driver(LocalDate.of(2031, 1, 1));
		booking(someone, myVehicle, PICKUP.plusHours(3).plusMinutes(1), "ACCEPTED");
		assertEquals(myVehicle, eligible(shipment(PICKUP, "REQUESTED"), null));
	}

	@Test
	void 첫_번째_차가_배차돼_있으면_두_번째_차를_고른다() {
		long second = vehicle(me, "CARGO", FIVE, false);
		long s = shipment(PICKUP, "REQUESTED");
		long first = eligible(s, null);
		long other = first == second ? myVehicle : second;

		DriverRef someone = driver(LocalDate.of(2031, 1, 1));
		booking(someone, first, PICKUP.plusHours(1), "ACCEPTED");
		assertEquals(other, eligible(s, null));
	}

	// ===== 운송 사업체 상태 (T3: 운송 수행 사업체가 ACTIVE 여야 함) =====

	@Test
	void 내_차인데_본인_사업체가_폐업이면_사업체_메시지() {
		ownBusiness(me, "CLOSED");
		BusinessException e = blocked(shipment(PICKUP, "REQUESTED"), null);
		assertEquals(HttpStatus.BAD_REQUEST, e.getStatus());
		assertEquals(CARRIER_MSG, e.getMessage());
	}

	@Test
	void 내_차인데_본인_사업체가_정지면_사업체_메시지() {
		ownBusiness(me, "SUSPENDED");
		assertEquals(CARRIER_MSG, blocked(shipment(PICKUP, "REQUESTED"), myVehicle).getMessage());
	}

	@Test
	void 회사_차인데_차_명의_회사가_폐업이면_사업체_메시지() {
		DriverRef d = driver(LocalDate.of(2031, 1, 1));
		companyVehicle(d, company("CLOSED"));
		BusinessException e = blockedFor(d, shipment(PICKUP, "REQUESTED"), null);
		assertEquals(HttpStatus.BAD_REQUEST, e.getStatus());
		assertEquals(CARRIER_MSG, e.getMessage());
	}

	@Test
	void 회사_차인데_차_명의_회사가_정지면_사업체_메시지() {
		DriverRef d = driver(LocalDate.of(2031, 1, 1));
		long v = companyVehicle(d, company("SUSPENDED"));
		assertEquals(CARRIER_MSG, blockedFor(d, shipment(PICKUP, "REQUESTED"), v).getMessage());
	}

	@Test
	void 본인_사업체가_폐업이어도_운영_중인_회사_차가_있으면_회사_차() {
		ownBusiness(me, "CLOSED");
		long companyCar = companyVehicle(me, company("ACTIVE"));
		vehicle(me, "CARGO", FIVE, false); // 가장 최근 차(목록 첫 번째)를 내 차로 → 규칙이 없으면 이 차가 골라짐
		assertEquals(companyCar, eligible(shipment(PICKUP, "REQUESTED"), null));
		assertEquals(CARRIER_MSG, blocked(shipment(PICKUP, "REQUESTED"), myVehicle).getMessage());
	}

	@Test
	void 폐업_회사_차가_어차피_조건에_안_맞으면_기존_차량_메시지() {
		ownBusiness(me, "CLOSED");
		jdbc.update("update vehicles set vehicle_type = 'BOX' where vehicle_id = ?", myVehicle);
		assertEquals(VEHICLE_MSG, blocked(shipment(PICKUP, "REQUESTED"), null).getMessage());
	}

	// ===== evaluate (상세 화면) =====

	@Test
	void evaluate_는_항목별_값과_첫_실패_메시지를_준다() {
		expireLicense(me, NOW.toLocalDate().minusDays(1));
		booking(me, vehicle(me, "CARGO", FIVE, false), PICKUP.minusHours(1), "ACCEPTED");
		EligibilityResult r = service.evaluate(driver(me), shipmentEntity(shipment(PICKUP, "REQUESTED")), null);
		assertFalse(r.pickupPassed());
		assertTrue(r.verified());
		assertTrue(r.drivable());
		assertFalse(r.licenseValid());
		assertTrue(r.scheduleConflict());
		assertTrue(r.vehicle().isPresent());
		assertFalse(r.eligible());
		assertEquals("면허 유효기간이 지났습니다. 면허 정보를 갱신해 주세요.", r.blockedReason());
	}

	@Test
	void evaluate_가_통과면_사유는_null() {
		EligibilityResult r = service.evaluate(driver(me), shipmentEntity(shipment(PICKUP, "REQUESTED")), null);
		assertTrue(r.eligible());
		assertNull(r.blockedReason());
		assertEquals(myVehicle, r.vehicle().orElseThrow().getVehicleId());
	}

	// ===== 기사 배차 수락 연결 (P3-5, 실제 Clock 빈) =====

	@Test
	void 배차_수락은_ACCEPTED_요청_ASSIGNED_이력_3행() {
		DriverRef d = driver(LocalDate.now(SEOUL).plusYears(3));
		long v = vehicle(d, "CARGO", FIVE, false);
		long s = shipment(LocalDateTime.now(SEOUL).plusDays(5).truncatedTo(ChronoUnit.HOURS), "REQUESTED");
		long assignmentId = pendingAssignment(s, d, v);

		decisionService.accept(d.userId(), assignmentId);
		em.flush();

		assertEquals("ACCEPTED", jdbc.queryForObject(
				"select status from shipment_assignments where shipment_assignment_id = ?", String.class, assignmentId));
		assertEquals(v, jdbc.queryForObject(
				"select vehicle_id from shipment_assignments where shipment_assignment_id = ?", Long.class, assignmentId));
		assertEquals("ASSIGNED",
				jdbc.queryForObject("select status from shipments where shipment_id = ?", String.class, s));
		assertEquals(List.of("SHIPMENT:REQUESTED>ASSIGNED", "ASSIGNMENT:->PENDING", "ASSIGNMENT:PENDING>ACCEPTED"),
				jdbc.queryForList("select target_type || ':' || coalesce(from_status, '-') || '>' || to_status"
						+ " from shipment_status_histories where shipment_id = ? order by history_id",
						String.class, s));
	}

	@Test
	void 배차_수락도_면허_만료면_막힌다() {
		DriverRef d = driver(LocalDate.now(SEOUL).minusDays(1));
		long v = vehicle(d, "CARGO", FIVE, false);
		long s = shipment(LocalDateTime.now(SEOUL).plusDays(5).truncatedTo(ChronoUnit.HOURS), "REQUESTED");
		long assignmentId = pendingAssignment(s, d, v);
		BusinessException e = assertThrows(BusinessException.class,
				() -> decisionService.accept(d.userId(), assignmentId));
		assertEquals("면허 유효기간이 지났습니다. 면허 정보를 갱신해 주세요.", e.getMessage());
	}

	/** 회사 직접 배차 모양의 PENDING 배차 (만든 사람 = 요청 보낸 사람) */
	private long pendingAssignment(long shipmentId, DriverRef d, long vehicleId) {
		long sender = jdbc.queryForObject("select sender_user_id from shipments where shipment_id = ?", Long.class,
				shipmentId);
		return TestAssignments.create(em, assignmentCreator, shipmentId, d.driverId(), vehicleId, null, sender,
				AssignmentStatus.PENDING);
	}

	@Test
	void 상세에_새_항목이_채워진다() {
		DriverRef d = driver(LocalDate.now(SEOUL).minusDays(1));
		vehicle(d, "CARGO", FIVE, false);
		long s = shipment(LocalDateTime.now(SEOUL).plusDays(5).truncatedTo(ChronoUnit.HOURS), "REQUESTED");

		OpenShipmentDetail detail = acceptService.getOpenDetail(d.userId(), s);
		OpenShipmentDetail.Eligibility e = detail.eligibility();
		assertTrue(e.verified());
		assertTrue(e.drivable());
		assertTrue(e.hasSuitableVehicle());
		assertFalse(e.licenseValid());
		assertFalse(e.scheduleConflict());
		assertFalse(e.pickupPassed());
		assertNull(detail.myApplication()); // 진행 중 지원서 없음 → canApply = 공개 + 검사 결과 (예전 canAccept 자리)
		assertFalse(e.canApply());
		assertEquals("면허 유효기간이 지났습니다. 면허 정보를 갱신해 주세요.", e.blockedReason());
	}

	@Test
	void 상세에서_통과면_수락_가능() {
		DriverRef d = driver(LocalDate.now(SEOUL).plusYears(3));
		vehicle(d, "CARGO", FIVE, false);
		long s = shipment(LocalDateTime.now(SEOUL).plusDays(5).truncatedTo(ChronoUnit.HOURS), "REQUESTED");

		OpenShipmentDetail detail = acceptService.getOpenDetail(d.userId(), s);
		OpenShipmentDetail.Eligibility e = detail.eligibility();
		assertTrue(e.licenseValid());
		assertNull(detail.myApplication()); // 진행 중 지원서 없음 → canApply = 공개 + 검사 결과 (예전 canAccept 자리)
		assertTrue(e.canApply());
		assertNull(e.blockedReason());
		// 1차 바로 수락 칸(canAccept)은 응답에서 빠짐 (화면은 canApply 만 씀)
		String json = jsonMapper.writeValueAsString(e);
		assertFalse(json.contains("canAccept"), json);
		assertTrue(json.contains("\"canApply\":true"), json);
	}

	// ===== 도우미 =====

	private record DriverRef(long userId, long driverId) {
	}

	private BusinessException blocked(long shipmentId, Long vehicleId) {
		Driver d = driver(me);
		Shipment s = shipmentEntity(shipmentId);
		return assertThrows(BusinessException.class, () -> service.assertEligible(d, s, vehicleId));
	}

	private BusinessException blockedFor(DriverRef ref, long shipmentId, Long vehicleId) {
		Driver d = driver(ref);
		Shipment s = shipmentEntity(shipmentId);
		return assertThrows(BusinessException.class, () -> service.assertEligible(d, s, vehicleId));
	}

	/** 운송사 겸 사업체 한 곳 (상태만 정함) */
	private long company(String status) {
		int n = SEQ.incrementAndGet();
		return jdbc.queryForObject("""
				insert into companies (company_name, business_number, business_type, is_shipper, is_carrier, status,
				                       verification_status, verified_at, created_at)
				values (?, ?, 'SOLE_PROPRIETOR', false, true, ?, 'APPROVED', localtimestamp, localtimestamp)
				returning company_id""", Long.class, "P32사업체" + n, "P32B" + n + "-" + System.nanoTime() % 100_000,
				status);
	}

	/** 기사를 본인 사업체(이 상태) 운영자로 (chk_driver_business: 두 칸 같이) */
	private void ownBusiness(DriverRef d, String status) {
		jdbc.update("update drivers set operates_independently = true, independent_business_company_id = ? where driver_id = ?",
				company(status), d.driverId());
	}

	/** 이 회사 명의 차 (CARGO 5톤) + 기사의 직영 소속 + 그 차를 기사에게 배정 */
	private long companyVehicle(DriverRef d, long companyId) {
		Long memberId = jdbc.queryForObject("""
				insert into company_members (user_id, company_id, affiliation_type, status, requested_at, approved_at, joined_at)
				values (?, ?, 'DIRECT', 'ACTIVE', localtimestamp, localtimestamp, localtimestamp)
				returning company_member_id""", Long.class, d.userId(), companyId);
		Long v = jdbc.queryForObject("""
				insert into vehicles (owner_type, owner_company_id, plate_number, vehicle_type, tonnage, has_lift,
				                      verification_status, verified_at, status, created_at)
				values ('COMPANY', ?, ?, 'CARGO', ?, false, 'APPROVED', localtimestamp, 'AVAILABLE', localtimestamp)
				returning vehicle_id""", Long.class, companyId, "P32회사차" + SEQ.incrementAndGet(), FIVE);
		jdbc.update("insert into vehicle_assignments (vehicle_id, driver_id, company_member_id, assigned_at) values (?, ?, ?, localtimestamp)",
				v, d.driverId(), memberId);
		return v;
	}

	private long eligible(long shipmentId, Long vehicleId) {
		return service.assertEligible(driver(me), shipmentEntity(shipmentId), vehicleId).getVehicleId();
	}

	private Driver driver(DriverRef ref) {
		em.clear();
		return driverRepository.findById(ref.driverId()).orElseThrow();
	}

	private Shipment shipmentEntity(long shipmentId) {
		return shipmentRepository.findById(shipmentId).orElseThrow();
	}

	private DriverRef driver(LocalDate licenseExpiry) {
		int n = SEQ.incrementAndGet();
		Long userId = jdbc.queryForObject("""
				insert into users (email, password_hash, name, phone, phone_verified_at, is_driver, terms_agreed_at, terms_version,
				                   privacy_agreed_at, privacy_version, created_at)
				select ?, password_hash, ?, phone, phone_verified_at, true, terms_agreed_at, terms_version, privacy_agreed_at, privacy_version, localtimestamp
				from users where email = 'choi@test.com'
				returning user_id""", Long.class, "p32-" + n + "@test.com", "기사" + n);
		Long driverId = jdbc.queryForObject("""
				insert into drivers (user_id, main_location, license_number, license_expiry_date, freight_certificate_number,
				                     operates_independently, verification_status, verified_at, is_drivable, created_at)
				values (?, '경기', ?, ?, ?, false, 'APPROVED', localtimestamp, true, localtimestamp)
				returning driver_id""", Long.class, userId, "P32-LIC-" + n, licenseExpiry, "P32-CERT-" + n);
		return new DriverRef(userId, driverId);
	}

	private void expireLicense(DriverRef d, LocalDate date) {
		jdbc.update("update drivers set license_expiry_date = ? where driver_id = ?", date, d.driverId());
	}

	private long vehicle(DriverRef owner, String type, BigDecimal tonnage, boolean lift) {
		return jdbc.queryForObject("""
				insert into vehicles (owner_type, owner_user_id, plate_number, vehicle_type, tonnage, has_lift,
				                      verification_status, verified_at, status, created_at)
				values ('USER', ?, ?, ?, ?, ?, 'APPROVED', localtimestamp, 'AVAILABLE', localtimestamp)
				returning vehicle_id""", Long.class, owner.userId(), "P32차" + SEQ.incrementAndGet(), type, tonnage,
				lift);
	}

	/** 시드① 행을 복사해 상차 시각 · 상태만 바꾼 요청 (CARGO 5톤, 리프트 불필요). requested_at = 상차 하루 전 */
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
				       updated_at = null, delivery_at = null, delivery_due_at = null,
				       required_vehicle_type = 'CARGO', required_tonnage = 5.00, requires_lift = false
				where shipment_id = ?""", "[P32] " + id, status, pickupAt, requestedAt, requestedAt, id);
		return id;
	}

	/** 기사 · 차량의 진행 중(또는 지난) 배차 1건 + 그 배차용 요청 */
	private void booking(DriverRef d, long vehicleId, LocalDateTime pickupAt, String status) {
		bookingOn(shipment(pickupAt, "DELIVERED".equals(status) ? "DELIVERED" : "ASSIGNED"), d, vehicleId, status);
	}

	private void bookingOn(long shipmentId, DriverRef d, long vehicleId, String status) {
		jdbc.update("""
				insert into shipment_assignments (shipment_id, driver_id, vehicle_id, assigned_by_user_id, status, assigned_at)
				select ?, ?, ?, ?, ?, requested_at from shipments where shipment_id = ?""",
				shipmentId, d.driverId(), vehicleId, d.userId(), status, shipmentId);
	}
}
