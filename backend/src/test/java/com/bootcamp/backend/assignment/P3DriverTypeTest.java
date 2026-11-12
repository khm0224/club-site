package com.bootcamp.backend.assignment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * 4-4 T3 기사 유형별 지원 · 선정 (개인 · 혼합 · 지입 · 직영 · 폐업 업체).
 * 기사는 SQL 이 아니라 실제 API 로 만듦: 가입 → 본인인증(demoCode) → 기사 인증(mock registry) → 차량 등록 → A 의 인증 흐름도 같이 확인.
 * 지원 · 선정 · 수락 · 직접 배차도 HTTP. 요청만 시드① 을 SQL 로 복사 (화주 = 이화주물산 hwaju, 직접 배차는 한빛운수).
 * 모든 것이 커밋되므로 각 테스트가 finally 에서 만든 것을 지움.
 */
class P3DriverTypeTest extends Ver18SpringTest {

	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	private static final AtomicInteger SEQ = new AtomicInteger();
	private static final String HANBIT = "2208162517";
	private static final String CARRIER_INACTIVE = "운송 사업체가 폐업 · 정지 상태라 이 차로는 운송할 수 없습니다.";

	/** registry.json 의 사람 (이름 · 휴대폰 · 면허 · 화물 자격) */
	private record Person(String name, String phone, String license, String licenseExpiry, String cert) {
	}

	private static final Person PARK = new Person("박개인", "010-3333-3333", "11-21-333333-03", "2031-07-01", "2022-009012");
	private static final Person JUNG = new Person("정혼합", "010-5555-5555", "11-23-555555-06", "2030-11-01", "2021-003456");
	private static final Person YUN = new Person("윤신규", "010-7777-7777", "11-25-777777-07", "2032-01-01", "2025-007777");

	@Autowired
	JdbcTemplate jdbc;

	/** 이 테스트가 만든 것 (finally 에서 지움) */
	private final List<Long> users = new ArrayList<>();
	private final List<Long> shipments = new ArrayList<>();
	private final List<String> createdCompanies = new ArrayList<>();
	private final List<Long> extraVehicles = new ArrayList<>();

	private record Driver(long userId, long driverId, String token) {
	}

	// ===== 개인 운송사업자 =====

	@Test
	void 개인_박개인은_내_차로_지원_선정_수락되고_운송사는_박개인화물_소속은_없다() throws Exception {
		try {
			Driver park = verifiedDriver(PARK, "INDIVIDUAL", null, "3456789013", null);
			assertEquals("박개인화물|true", one("select c.company_name || '|' || d.operates_independently from drivers d"
					+ " join companies c on c.company_id = d.independent_business_company_id where d.driver_id = "
					+ park.driverId()));
			long v = registerVehicle(park, "서울56아7890", "REFRIGERATED", "1.0");
			assertEquals("USER", one("select owner_type from vehicles where vehicle_id = " + v));

			long s = shipment(hwajuCompany(), hwaju(), 3, "REFRIGERATED", "1.0");
			long app = apply(park, s, v);
			long asg = select(app, login("hwaju@test.com"));
			Res ok = post("/api/assignments/" + asg + "/accept", null, park.token());
			assertEquals(200, ok.status(), ok.body());

			assertEquals("ACCEPTED|" + v + "|3456789013|null", carrierRow(asg));
		} finally {
			cleanUp();
		}
	}

	// ===== 혼합 (한빛 직영 + 본인 사업체) =====

	@Test
	void 혼합_정혼합은_내_차면_정혼합운송_회사_차면_한빛운수와_직영_소속() throws Exception {
		try {
			freePlate("경기56바7890");
			Driver jung = verifiedDriver(JUNG, "HYBRID", "DIRECT", "5678901230", HANBIT);
			long member = hanbitMember(jung);
			assertEquals("DIRECT|ACTIVE", one("select affiliation_type || '|' || status from company_members"
					+ " where company_member_id = " + member));
			long own = registerVehicle(jung, "인천78자1234", "CARGO", "1.0");
			long truck = registerVehicle(jung, "경기56바7890", "CARGO", "2.5");
			assertEquals("USER|COMPANY", one("select (select owner_type from vehicles where vehicle_id = " + own
					+ ") || '|' || (select owner_type from vehicles where vehicle_id = " + truck + ")"));
			String hwajuToken = login("hwaju@test.com");

			// (a) 내 차로 지원 → 운송사 = 본인 사업체, 소속 없음
			long s1 = shipment(hwajuCompany(), hwaju(), 3, "CARGO", "1.0");
			long a1 = select(apply(jung, s1, own), hwajuToken);
			assertEquals("PENDING|" + own + "|5678901230|null", carrierRow(a1));

			// (b) 2.5톤 요청: 내 차(1톤)는 못 감 → 한빛 명의 차, 운송사 = 한빛운수 + 직영 소속 행
			long s2 = shipment(hwajuCompany(), hwaju(), 5, "CARGO", "2.5");
			long a2 = select(apply(jung, s2, null), hwajuToken);
			assertEquals("PENDING|" + truck + "|" + HANBIT + "|" + member, carrierRow(a2));
			assertEquals("DIRECT", affiliationOf(a2));
		} finally {
			cleanUp();
		}
	}

	@Test
	void 혼합_정혼합은_한빛_배차_담당자가_직접_배차할_수_있다() throws Exception {
		try {
			freePlate("경기56바7890");
			Driver jung = verifiedDriver(JUNG, "HYBRID", "DIRECT", "5678901230", HANBIT);
			long member = hanbitMember(jung);
			registerVehicle(jung, "인천78자1234", "CARGO", "1.0");
			long truck = registerVehicle(jung, "경기56바7890", "CARGO", "2.5");

			long hanbit = companyId(HANBIT);
			String dispatcherEmail = hanbitDispatcher(hanbit);
			long dispatcher = userId(dispatcherEmail);
			long s = shipment(hanbit, dispatcher, 4, "CARGO", "2.5");

			Res r = post("/api/requests/" + s + "/assignments", "{\"driverId\":" + jung.driverId() + "}",
					login(dispatcherEmail));
			assertEquals(201, r.status(), r.body());
			long asg = Long.parseLong(field(r.body(), "shipmentAssignmentId"));
			assertEquals("PENDING|" + truck + "|" + HANBIT + "|" + member, carrierRow(asg));
			assertEquals(String.valueOf(dispatcher),
					one("select assigned_by_user_id from shipment_assignments where shipment_assignment_id = " + asg));
		} finally {
			cleanUp();
		}
	}

	@Test
	void 혼합_정혼합은_본인_사업체가_폐업이면_내_차는_막히고_한빛_차로는_간다() throws Exception {
		try {
			freePlate("경기56바7890");
			Driver jung = verifiedDriver(JUNG, "HYBRID", "DIRECT", "5678901230", HANBIT);
			long own = registerVehicle(jung, "인천78자1234", "CARGO", "1.0");
			long truck = registerVehicle(jung, "경기56바7890", "CARGO", "2.5");
			jdbc.update("update companies set status = 'CLOSED' where business_number = '5678901230'");

			long s = shipment(hwajuCompany(), hwaju(), 3, "CARGO", "1.0");
			Res mine = post("/api/requests/" + s + "/applications", "{\"vehicleId\":" + own + "}", jung.token());
			assertEquals(400, mine.status(), mine.body());
			assertEquals(CARRIER_INACTIVE, field(mine.body(), "message"));

			long asg = select(apply(jung, s, null), login("hwaju@test.com"));
			assertEquals("PENDING|" + truck + "|" + HANBIT + "|" + hanbitMember(jung), carrierRow(asg));
		} finally {
			cleanUp();
		}
	}

	// ===== 지입 · 직영 (시드) =====

	@Test
	void 지입_김지입과_직영_최직영은_한빛운수와_각자의_소속으로_선정된다() throws Exception {
		try {
			String hwajuToken = login("hwaju@test.com");
			Driver kim = seedDriver("kim@test.com");
			long sKim = shipment(hwajuCompany(), hwaju(), 20, "WING_BODY", "5.0");
			long aKim = select(apply(kim, sKim, null), hwajuToken);
			long kimTruck = vehicleId("경기34사5678");
			assertEquals("PENDING|" + kimTruck + "|" + HANBIT + "|" + hanbitMember(kim), carrierRow(aKim));
			assertEquals("JIIP", affiliationOf(aKim));
			// 지입은 본인 사업체(김지입운송)가 있어도 운송사는 차 명의 회사
			assertNotEquals("1234567891", one("select c.business_number from shipment_assignments a"
					+ " join companies c on c.company_id = a.carrier_company_id where a.shipment_assignment_id = " + aKim));

			Driver choi = seedDriver("choi@test.com");
			long sChoi = shipment(hwajuCompany(), hwaju(), 22, "CARGO", "5.0");
			long aChoi = select(apply(choi, sChoi, null), hwajuToken);
			assertEquals("PENDING|" + vehicleId("경기12바3456") + "|" + HANBIT + "|" + hanbitMember(choi),
					carrierRow(aChoi));
			assertEquals("DIRECT", affiliationOf(aChoi));
		} finally {
			cleanUp();
		}
	}

	// ===== 폐업 업체 =====

	/** A 의 기사 인증 흐름이 돌려주는 그대로 확인 (코드는 안 바꿈): 200 + REJECTED + 사유, 기사는 미인증 → 차량 등록 403 */
	@Test
	void 폐업상사를_본인_사업체로_인증하면_거절된다() throws Exception {
		try {
			String token = signupWithPhone(YUN);
			Res r = post("/api/verifications/driver", verificationBody(YUN, "INDIVIDUAL", null, "1018600006", null), token);
			assertEquals(200, r.status(), r.body());
			assertEquals("REJECTED", field(r.body(), "status"));
			assertTrue(r.body().contains("폐업한 사업자입니다."), r.body());

			long userId = users.get(users.size() - 1);
			assertEquals("NOT_APPROVED|false|null", one("select verification_status || '|' || operates_independently"
					+ " || '|' || coalesce(independent_business_company_id::text, 'null') from drivers where user_id = " + userId));
			assertEquals("0", one("select count(*) from companies where business_number = '1018600006'"),
					"거절이면 회사 행을 만들지 않음");
			assertTrue(one("select rejection_reason from driver_applications a join drivers d on d.driver_id = a.driver_id"
					+ " where d.user_id = " + userId).contains("폐업한 사업자입니다."));

			Res car = post("/api/vehicles", "{\"plateNumber\":\"서울56아7890\",\"vehicleType\":\"REFRIGERATED\",\"tonnage\":1.0}",
					token);
			assertEquals(403, car.status(), car.body());
		} finally {
			cleanUp();
		}
	}

	/** 인증 · 등록이 끝난 뒤 본인 사업체가 폐업(SQL) → 지원 · 선정 · 배차 수락 모두 400 + 사업체 메시지, 아무것도 안 바뀜 */
	@Test
	void 인증_뒤_본인_사업체가_폐업하면_지원_선정_수락이_막힌다() throws Exception {
		try {
			Driver park = verifiedDriver(PARK, "INDIVIDUAL", null, "3456789013", null);
			long v = registerVehicle(park, "서울56아7890", "REFRIGERATED", "1.0");
			String hwajuToken = login("hwaju@test.com");

			long sPending = shipment(hwajuCompany(), hwaju(), 3, "REFRIGERATED", "1.0");
			long pendingApp = apply(park, sPending, v);
			long sAssigned = shipment(hwajuCompany(), hwaju(), 5, "REFRIGERATED", "1.0");
			long pendingAsg = select(apply(park, sAssigned, v), hwajuToken);
			long sNew = shipment(hwajuCompany(), hwaju(), 7, "REFRIGERATED", "1.0");

			jdbc.update("update companies set status = 'CLOSED' where business_number = '3456789013'");

			Res applyRes = post("/api/requests/" + sNew + "/applications", "{\"vehicleId\":" + v + "}", park.token());
			assertEquals(400, applyRes.status(), applyRes.body());
			assertEquals(CARRIER_INACTIVE, field(applyRes.body(), "message"));
			assertEquals("0", one("select count(*) from shipment_applications where shipment_id = " + sNew));

			Res selectRes = post("/api/applications/" + pendingApp + "/select", "{}", hwajuToken);
			assertEquals(400, selectRes.status(), selectRes.body());
			assertEquals(CARRIER_INACTIVE, field(selectRes.body(), "message"));
			assertEquals("PENDING|REQUESTED", one("select a.status || '|' || s.status from shipment_applications a"
					+ " join shipments s on s.shipment_id = a.shipment_id where a.shipment_application_id = " + pendingApp));

			Res acceptRes = post("/api/assignments/" + pendingAsg + "/accept", null, park.token());
			assertEquals(400, acceptRes.status(), acceptRes.body());
			assertEquals(CARRIER_INACTIVE, field(acceptRes.body(), "message"));
			assertEquals("PENDING",
					one("select status from shipment_assignments where shipment_assignment_id = " + pendingAsg));
		} finally {
			cleanUp();
		}
	}

	// ===== 기사 만들기 (실제 API) =====

	/** 가입 → 본인인증 → 기사 인증 (APPROVED 확인) */
	private Driver verifiedDriver(Person p, String requestedType, String affiliation, String business, String carrier)
			throws Exception {
		for (String bn : new String[] { business, carrier }) {
			if (bn != null && "0".equals(one("select count(*) from companies where business_number = '" + bn + "'"))) {
				createdCompanies.add(bn); // 인증이 새로 만드는 회사 행 (원래 있던 한빛 · 김지입운송은 안 지움)
			}
		}
		String token = signupWithPhone(p);
		Res r = post("/api/verifications/driver", verificationBody(p, requestedType, affiliation, business, carrier),
				token);
		assertEquals(200, r.status(), r.body());
		assertEquals("APPROVED", field(r.body(), "status"), r.body());
		long userId = users.get(users.size() - 1);
		return new Driver(userId, Long.parseLong(one("select driver_id from drivers where user_id = " + userId)),
				token);
	}

	private String signupWithPhone(Person p) throws Exception {
		String email = "p3t3-" + SEQ.incrementAndGet() + "-" + System.nanoTime() + "@test.com";
		Res signup = post("/api/auth/signup/driver", "{\"email\":\"" + email + "\",\"password\":\"password123\","
				+ "\"name\":\"" + p.name() + "\",\"phone\":\"" + p.phone() + "\",\"licenseNumber\":\"" + p.license()
				+ "\",\"licenseExpiryDate\":\"" + p.licenseExpiry() + "\",\"agreeTerms\":true,\"agreePrivacy\":true}",
				null);
		assertEquals(201, signup.status(), signup.body());
		users.add(userId(email));
		String token = login(email);

		Res code = post("/api/verifications/phone/request", "{\"phone\":\"" + p.phone() + "\"}", token);
		assertEquals(200, code.status(), code.body());
		Res confirm = post("/api/verifications/phone/confirm",
				"{\"phone\":\"" + p.phone() + "\",\"code\":\"" + field(code.body(), "demoCode") + "\"}", token);
		assertEquals(200, confirm.status(), confirm.body());
		return token;
	}

	private static String verificationBody(Person p, String requestedType, String affiliation, String business,
			String carrier) {
		return "{\"requestedType\":\"" + requestedType + "\""
				+ (affiliation == null ? "" : ",\"affiliationType\":\"" + affiliation + "\"")
				+ ",\"licenseNumber\":\"" + p.license() + "\",\"licenseExpiryDate\":\"" + p.licenseExpiry() + "\""
				+ ",\"freightCertificateNumber\":\"" + p.cert() + "\""
				+ (business == null ? "" : ",\"businessNumber\":\"" + business + "\"")
				+ (carrier == null ? "" : ",\"carrierBusinessNumber\":\"" + carrier + "\"") + "}";
	}

	private long registerVehicle(Driver d, String plate, String type, String tonnage) throws Exception {
		Res r = post("/api/vehicles",
				"{\"plateNumber\":\"" + plate + "\",\"vehicleType\":\"" + type + "\",\"tonnage\":" + tonnage + "}",
				d.token());
		assertEquals(201, r.status(), r.body());
		long id = Long.parseLong(field(r.body(), "vehicleId"));
		extraVehicles.add(id);
		return id;
	}

	private Driver seedDriver(String email) throws Exception {
		long userId = userId(email);
		return new Driver(userId, Long.parseLong(one("select driver_id from drivers where user_id = " + userId)),
				login(email));
	}

	/**
	 * P3VehicleTests 가 경기56바7890 을 choi 에게 등록하고 INACTIVE 로 남겨 둠 (실행 순서에 따라 있을 수도 없을 수도).
	 * 남아 있으면 정혼합 등록이 409 라서, 그 차에 걸린 지원 · 배차가 없을 때만 배정 · 차 행을 지움 (A 의 테스트 격리 문제)
	 */
	private void freePlate(String plate) {
		List<Long> ids = jdbc.queryForList("select vehicle_id from vehicles where plate_number = ?", Long.class, plate);
		for (long id : ids) {
			int used = jdbc.queryForObject("""
					select (select count(*) from shipment_assignments where vehicle_id = ?)
					     + (select count(*) from shipment_applications where vehicle_id = ?)""", Integer.class, id, id);
			assertEquals(0, used, plate + " 이 운송에 쓰이고 있어 지울 수 없음");
			jdbc.update("delete from vehicle_assignments where vehicle_id = ?", id);
			jdbc.update("delete from verification_documents where vehicle_id = ?", id);
			jdbc.update("delete from vehicles where vehicle_id = ?", id);
		}
	}

	/** 한빛운수 ACTIVE 배차 담당자(DISPATCHER) 한 명 → email (비밀번호 = hwaju 와 같음) */
	private String hanbitDispatcher(long hanbit) {
		String email = "p3t3-disp-" + SEQ.incrementAndGet() + "-" + System.nanoTime() + "@test.com";
		Long userId = jdbc.queryForObject("""
				insert into users (email, password_hash, name, phone, phone_verified_at, is_requester, terms_agreed_at, terms_version,
				                   privacy_agreed_at, privacy_version, created_at)
				select ?, password_hash, '한빛배차', phone, phone_verified_at, true, terms_agreed_at, terms_version, privacy_agreed_at, privacy_version, localtimestamp
				from users where email = 'hwaju@test.com'
				returning user_id""", Long.class, email);
		users.add(userId);
		Long memberId = jdbc.queryForObject("""
				insert into company_members (user_id, company_id, status, requested_at, approved_at, joined_at)
				values (?, ?, 'ACTIVE', localtimestamp, localtimestamp, localtimestamp)
				returning company_member_id""", Long.class, userId, hanbit);
		jdbc.update("insert into company_member_roles (company_member_id, role) values (?, 'DISPATCHER')", memberId);
		return email;
	}

	// ===== 지원 · 선정 (HTTP) =====

	private long apply(Driver d, long shipmentId, Long vehicleId) throws Exception {
		Res r = post("/api/requests/" + shipmentId + "/applications",
				vehicleId == null ? "{}" : "{\"vehicleId\":" + vehicleId + "}", d.token());
		assertEquals(201, r.status(), r.body());
		assertEquals("PENDING", field(r.body(), "status"));
		return Long.parseLong(field(r.body(), "shipmentApplicationId"));
	}

	/** 선정 → 배차 번호 */
	private long select(long applicationId, String reviewerToken) throws Exception {
		Res r = post("/api/applications/" + applicationId + "/select", "{}", reviewerToken);
		assertEquals(200, r.status(), r.body());
		return Long.parseLong(field(r.body(), "shipmentAssignmentId"));
	}

	// ===== 요청 · 조회 =====

	/** 시드① 을 복사한 회사 요청 (상차 = 오늘 + days 일 10시, 상온 화물) */
	private long shipment(long senderCompanyId, long senderUserId, int days, String type, String tonnage) {
		String cols = String.join(", ", jdbc.queryForList("""
				select column_name from information_schema.columns
				where table_name = 'shipments' and column_name <> 'shipment_id' order by ordinal_position""",
				String.class));
		Long id = jdbc.queryForObject("insert into shipments (" + cols + ") select " + cols
				+ " from shipments where title like '[시드①]%' returning shipment_id", Long.class);
		shipments.add(id);
		LocalDateTime pickupAt = LocalDateTime.now(SEOUL).truncatedTo(ChronoUnit.DAYS).plusDays(days).plusHours(10);
		LocalDateTime requestedAt = LocalDateTime.now(SEOUL).minusHours(1);
		jdbc.update("""
				update shipments set title = ?, status = 'REQUESTED', pickup_at = ?, requested_at = ?, excluded_cargo_confirmed_at = ?,
				       updated_at = null, delivery_at = null, delivery_due_at = null, group_id = null,
				       required_vehicle_type = ?, required_tonnage = ?::numeric, requires_lift = false,
				       cargo_temperature = 'AMBIENT', max_onboard_weight_kg = least(max_onboard_weight_kg, 500),
				       request_type = 'COMPANY', sender_company_id = ?, sender_user_id = ?, created_by_user_id = ?
				where shipment_id = ?""", "[P3T3] " + id, pickupAt, requestedAt, requestedAt, type, tonnage,
				senderCompanyId, senderUserId, senderUserId, id);
		return id;
	}

	/** "배차 상태|차량|운송사 사업자번호|소속 번호(없으면 null)" */
	private String carrierRow(long assignmentId) {
		return one("""
				select a.status || '|' || a.vehicle_id || '|' || coalesce(c.business_number, 'null') || '|'
				       || coalesce(a.company_member_id::text, 'null')
				from shipment_assignments a left join companies c on c.company_id = a.carrier_company_id
				where a.shipment_assignment_id = """ + assignmentId);
	}

	private String affiliationOf(long assignmentId) {
		return one("select m.affiliation_type from shipment_assignments a join company_members m"
				+ " on m.company_member_id = a.company_member_id where a.shipment_assignment_id = " + assignmentId);
	}

	/** 기사의 한빛운수 ACTIVE 소속 행 */
	private long hanbitMember(Driver d) {
		return Long.parseLong(one("select m.company_member_id from company_members m join companies c on c.company_id = m.company_id"
				+ " where m.user_id = " + d.userId() + " and c.business_number = '" + HANBIT + "' and m.status = 'ACTIVE'"));
	}

	private long hwaju() {
		return userId("hwaju@test.com");
	}

	private long hwajuCompany() {
		return companyId("4567890121");
	}

	private long companyId(String businessNumber) {
		return jdbc.queryForObject("select company_id from companies where business_number = ?", Long.class,
				businessNumber);
	}

	private long userId(String email) {
		return jdbc.queryForObject("select user_id from users where email = ?", Long.class, email);
	}

	private long vehicleId(String plate) {
		return jdbc.queryForObject("select vehicle_id from vehicles where plate_number = ?", Long.class, plate);
	}

	private String one(String sql) {
		List<Map<String, Object>> rows = jdbc.queryForList(sql);
		assertEquals(1, rows.size(), sql);
		Object v = rows.get(0).values().iterator().next();
		return v == null ? null : v.toString();
	}

	// ===== 뒷정리 =====

	/** 요청에 걸린 것 → 요청 → 만든 기사 · 담당자의 인증 · 소속 · 차량 → 회원 → 인증이 새로 만든 회사 */
	private void cleanUp() {
		for (long s : shipments) {
			jdbc.update("delete from notifications where shipment_id = ?", s);
			jdbc.update("delete from shipment_status_histories where shipment_id = ?", s);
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
			jdbc.update("delete from driver_applications where driver_id in (select driver_id from drivers where user_id = ?)", u);
			jdbc.update("delete from verification_documents where driver_id in (select driver_id from drivers where user_id = ?)"
					+ " or uploaded_by_user_id = ?", u, u);
		}
		for (long v : extraVehicles) {
			jdbc.update("delete from vehicle_assignments where vehicle_id = ?", v);
			jdbc.update("delete from verification_documents where vehicle_id = ?", v);
			jdbc.update("delete from vehicles where vehicle_id = ?", v);
		}
		for (long u : users) {
			jdbc.update("delete from vehicles where owner_user_id = ?", u);
			jdbc.update("""
					delete from company_member_roles where company_member_id in
					  (select company_member_id from company_members where user_id = ?)""", u);
			jdbc.update("delete from company_members where user_id = ?", u);
			jdbc.update("delete from drivers where user_id = ?", u);
			jdbc.update("delete from users where user_id = ?", u);
		}
		for (String bn : createdCompanies) {
			jdbc.update("delete from companies where business_number = ?", bn);
		}
		assertFalse(jdbc.queryForObject("select count(*) > 0 from vehicles where plate_number in ('서울56아7890', '인천78자1234')",
				Boolean.class), "뒷정리 뒤 등록한 차가 남음");
		users.clear();
		shipments.clear();
		createdCompanies.clear();
		extraVehicles.clear();
	}
}
