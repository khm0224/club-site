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
import java.util.Map;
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

import com.bootcamp.backend.assignment.dto.ApplicantItem;
import com.bootcamp.backend.assignment.dto.ApplicationResponse;
import com.bootcamp.backend.assignment.dto.MyApplicationItem;
import com.bootcamp.backend.assignment.dto.SelectResponse;
import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentApplicationStatus;
import com.bootcamp.backend.assignment.service.ApplicationReviewService;
import com.bootcamp.backend.assignment.service.ApplicationService;
import com.bootcamp.backend.assignment.service.AssignmentCreator;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.support.TestAssignments;
import com.bootcamp.backend.support.Ver18Database;
import com.bootcamp.backend.support.Ver18SpringTest;

import jakarta.persistence.EntityManager;

/**
 * P3-4 화주 · 회사 담당자의 지원자 목록 · 선정 · 거절 (+ 바로 ACCEPTED 배차도 같은 배차 생성 함수로 운송사 · 소속을 남기는지).
 * 트랜잭션 안에서 SQL 로 기사 · 차량 · 요청 · 지원서를 만들고 끝나면 되돌림 (ApplicationServiceTest 와 같은 방식).
 * 요청은 시드① 복사본 = 이화주물산 회사 요청 (보낸 사람 hwaju = ADMIN + REQUESTER).
 */
@Transactional
class ApplicationReviewServiceTest extends Ver18SpringTest {

	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	private static final BigDecimal FIVE = new BigDecimal("5.00");
	private static final AtomicInteger SEQ = new AtomicInteger();

	private static final String APP_NOT_FOUND = "지원서를 찾을 수 없습니다.";
	private static final String TAKEN = "이미 배차된 요청입니다.";
	private static final String NOT_PENDING_SELECT = "검토 중인 지원서만 선정할 수 있습니다.";
	private static final String NOT_PENDING_REJECT = "검토 중인 지원서만 거절할 수 있습니다.";
	private static final String REVIEWER_ONLY = "지원자 선정 · 거절은 회사 관리자 · 배차 담당자만 할 수 있습니다.";
	private static final String OUTSIDER_VIEW = "내 요청만 볼 수 있습니다.";
	private static final String OUTSIDER_REVIEW = "내 요청의 지원서만 처리할 수 있습니다.";
	private static final String AUTO_REJECT = "다른 기사님이 선정되었습니다.";
	private static final String NO_VEHICLE = "요청 조건에 맞는 승인된 운행 가능 차량이 없습니다.";

	@Autowired
	JdbcTemplate jdbc;
	@Autowired
	EntityManager em;
	@Autowired
	ApplicationReviewService reviewService;
	@Autowired
	ApplicationService applicationService;
	@Autowired
	AssignmentCreator assignmentCreator;
	@Autowired
	PlatformTransactionManager txManager;

	private long hwaju;
	private long hwajuCompany;
	private long park;
	private DriverRef d1;
	private long v1;

	@BeforeEach
	void setUp() {
		hwaju = userId("hwaju@test.com");
		park = userId("park@test.com");
		hwajuCompany = companyId("4567890121");
		d1 = driver(LocalDate.now(SEOUL).plusYears(3));
		v1 = vehicle(d1, FIVE);
	}

	// ===== 목록 =====

	@Test
	void 목록은_보낸_사람과_회사_ADMIN_DISPATCHER_REQUESTER_가_본다() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		app(s, d1, "PENDING", now().minusHours(1), null);
		long dispatcher = member(hwajuCompany, "DISPATCHER");
		long requester = member(hwajuCompany, "REQUESTER");
		long admin = member(hwajuCompany, "ADMIN");

		for (long viewer : new long[] { hwaju, dispatcher, requester, admin }) {
			assertEquals(1, reviewService.getApplicants(viewer, s, null).size());
		}
	}

	@Test
	void 목록은_외부인_403_없는_요청_404() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long otherCompanyAdmin = member(companyId("2208162517"), "ADMIN");

		for (long outsider : new long[] { park, otherCompanyAdmin }) {
			BusinessException e = assertThrows(BusinessException.class,
					() -> reviewService.getApplicants(outsider, s, null));
			assertEquals(HttpStatus.FORBIDDEN, e.getStatus());
			assertEquals(OUTSIDER_VIEW, e.getMessage());
		}
		BusinessException e = assertThrows(BusinessException.class,
				() -> reviewService.getApplicants(hwaju, Long.MAX_VALUE, null));
		assertEquals(HttpStatus.NOT_FOUND, e.getStatus());
	}

	@Test
	void 목록은_PENDING_먼저_지원_오래된_순_check_는_PENDING_만_기사_차량_요약() {
		DriverRef d2 = driver(LocalDate.now(SEOUL).plusYears(3));
		DriverRef d3 = driver(LocalDate.now(SEOUL).plusYears(3));
		long v2 = vehicle(d2, FIVE);
		long s = shipment(now().plusDays(3), "REQUESTED");
		long withdrawn = app(s, d3, "WITHDRAWN", now().minusHours(5), null);
		long newer = app(s, d1, "PENDING", now().minusHours(1), null);
		long older = app(s, d2, "PENDING", now().minusHours(3), v2);

		List<ApplicantItem> all = reviewService.getApplicants(hwaju, s, null);
		assertEquals(List.of(older, newer, withdrawn),
				all.stream().map(i -> i.application().shipmentApplicationId()).toList());

		ApplicantItem first = all.get(0);
		assertEquals(d2.driverId(), first.driver().driverId());
		assertEquals(d2.name(), first.driver().name());
		assertEquals(v2, first.vehicle().vehicleId());
		assertEquals(0, FIVE.compareTo(first.vehicle().tonnage()));
		assertFalse(first.vehicle().hasLift());
		assertTrue(first.check().canSelect());
		assertNull(first.check().blockedReason());
		assertNull(all.get(1).vehicle());
		assertNull(all.get(2).check());

		List<ApplicantItem> pending = reviewService.getApplicants(hwaju, s, ShipmentApplicationStatus.PENDING);
		assertEquals(List.of(older, newer), pending.stream().map(i -> i.application().shipmentApplicationId()).toList());
	}

	@Test
	void 목록_check_는_선정_조건을_그대로_보여준다() {
		DriverRef expired = driver(LocalDate.now(SEOUL).minusDays(1));
		vehicle(expired, FIVE);
		long s = shipment(now().plusDays(3), "REQUESTED");
		app(s, expired, "PENDING", now().minusHours(1), null);
		long assigned = shipment(now().plusDays(3), "ASSIGNED");
		app(assigned, d1, "PENDING", now().minusHours(1), null);

		ApplicantItem.Check c = reviewService.getApplicants(hwaju, s, null).get(0).check();
		assertFalse(c.canSelect());
		assertEquals("면허 유효기간이 지났습니다. 면허 정보를 갱신해 주세요.", c.blockedReason());

		ApplicantItem.Check taken = reviewService.getApplicants(hwaju, assigned, null).get(0).check();
		assertFalse(taken.canSelect());
		assertEquals(TAKEN, taken.blockedReason());
	}

	@Test
	void 묶음_목록은_묶음_전체_행의_지원서() {
		UUID g = UUID.randomUUID();
		DriverRef d2 = driver(LocalDate.now(SEOUL).plusYears(3));
		vehicle(d2, FIVE);
		long a = grouped(shipment(now().plusDays(3), "ASSIGNED"), g);
		long b = grouped(shipment(now().plusDays(3), "REQUESTED"), g);
		long onA = app(a, d1, "PENDING", now().minusHours(2), null);
		long onB = app(b, d2, "PENDING", now().minusHours(1), null);

		for (long viewFrom : new long[] { a, b }) {
			assertEquals(List.of(onA, onB), reviewService.getApplicants(hwaju, viewFrom, null).stream()
					.map(i -> i.application().shipmentApplicationId()).toList());
		}
	}

	@Test
	void 일정이_다른_묶음의_지원서는_다른_행으로_이동하지_않는다() {
		UUID g = UUID.randomUUID();
		// 일정이 다른 운송은 별도 계획이므로 배차된 행의 지원서를 3일 뒤 행으로 옮기지 않음
		long passedAssigned = grouped(shipment(now().minusHours(2), "ASSIGNED"), g);
		grouped(shipment(now().plusDays(3), "REQUESTED"), g);
		app(passedAssigned, d1, "PENDING", now().minusHours(5), null);

		ApplicantItem.Check c = reviewService.getApplicants(hwaju, passedAssigned, null).get(0).check();
		assertFalse(c.canSelect());
		assertEquals(TAKEN, c.blockedReason());

		// 남은 행이 없으면 선정할 수 없음
		UUID full = UUID.randomUUID();
		long only = grouped(shipment(now().plusDays(3), "ASSIGNED"), full);
		app(only, d1, "PENDING", now().minusHours(1), null);
		ApplicantItem.Check none = reviewService.getApplicants(hwaju, only, null).get(0).check();
		assertFalse(none.canSelect());
		assertEquals(TAKEN, none.blockedReason());
	}

	// ===== 선정 =====

	@Test
	void 선정하면_지원서_SELECTED_배차_PENDING_요청_ASSIGNED_이력_2행_나머지_자동_거절_알림() {
		DriverRef d2 = driver(LocalDate.now(SEOUL).plusYears(3));
		DriverRef d3 = driver(LocalDate.now(SEOUL).plusYears(3));
		vehicle(d2, FIVE);
		long s = shipment(now().plusDays(3), "REQUESTED");
		long mine = app(s, d1, "PENDING", now().minusHours(2), null); // 차 미지정 → 자동으로 v1
		long other = app(s, d2, "PENDING", now().minusHours(1), null);
		long withdrawn = app(s, d3, "WITHDRAWN", now().minusHours(3), null);

		SelectResponse r = reviewService.select(hwaju, mine, null);
		flushClear();

		assertEquals(ShipmentApplicationStatus.SELECTED, r.application().status());
		assertEquals(v1, r.application().vehicleId());
		assertNotNull(r.application().reviewedAt());
		assertEquals(AssignmentStatus.PENDING, r.assignmentStatus());

		Map<String, Object> asg = jdbc.queryForMap("select * from shipment_assignments where shipment_id = ?", s);
		assertEquals(r.shipmentAssignmentId(), ((Number) asg.get("shipment_assignment_id")).longValue());
		assertEquals("PENDING", asg.get("status"));
		assertEquals(mine, ((Number) asg.get("shipment_application_id")).longValue());
		assertEquals(d1.driverId(), ((Number) asg.get("driver_id")).longValue());
		assertEquals(v1, ((Number) asg.get("vehicle_id")).longValue());
		assertEquals(hwaju, ((Number) asg.get("assigned_by_user_id")).longValue());
		assertNull(asg.get("accepted_at"));
		assertNull(asg.get("carrier_company_id")); // 개인 기사 · 본인 차 · 본인 사업체 없음
		assertNull(asg.get("company_member_id"));

		assertEquals("ASSIGNED", shipmentStatus(s));
		assertEquals(List.of("SHIPMENT:REQUESTED>ASSIGNED", "ASSIGNMENT:->PENDING"), history(s));

		assertEquals("SELECTED", appStatus(mine));
		assertEquals(hwaju, longCol(mine, "reviewed_by_user_id"));
		assertEquals(v1, longCol(mine, "vehicle_id"));
		assertEquals("REJECTED", appStatus(other));
		assertEquals(AUTO_REJECT, strCol(other, "rejection_reason"));
		assertEquals(hwaju, longCol(other, "reviewed_by_user_id"));
		assertNotNull(strCol(other, "reviewed_at"));
		assertEquals("WITHDRAWN", appStatus(withdrawn));
		assertNull(strCol(withdrawn, "rejection_reason"));

		assertEquals(1, notifications(d1, "APPLICATION_SELECTED", s).size());
		List<String> rejected = notifications(d2, "APPLICATION_REJECTED", s);
		assertEquals(1, rejected.size());
		assertTrue(rejected.get(0).contains(AUTO_REJECT), rejected.get(0));
		assertEquals(0, notifications(d3, "APPLICATION_REJECTED", s).size());
	}

	@Test
	void 선정_차량은_본문_차_먼저_그다음_지원서_차() {
		long v2 = vehicle(d1, FIVE);
		long s1 = shipment(now().plusDays(3), "REQUESTED");
		long a1 = app(s1, d1, "PENDING", now().minusHours(1), v1);
		assertEquals(v2, reviewService.select(hwaju, a1, v2).application().vehicleId());
		flushClear();
		assertEquals(v2, assignmentVehicle(s1));
		assertEquals(v2, longCol(a1, "vehicle_id"));

		DriverRef d2 = driver(LocalDate.now(SEOUL).plusYears(3));
		vehicle(d2, FIVE);
		long v3 = vehicle(d2, FIVE);
		long s2 = shipment(now().plusDays(6), "REQUESTED");
		long a2 = app(s2, d2, "PENDING", now().minusHours(1), v3);
		assertEquals(v3, reviewService.select(hwaju, a2, null).application().vehicleId());
		flushClear();
		assertEquals(v3, assignmentVehicle(s2));
	}

	@Test
	void 남의_차나_조건에_안_맞는_차로_선정하면_400_아무것도_안_바뀐다() {
		long othersCar = vehicle(driver(LocalDate.now(SEOUL).plusYears(3)), FIVE);
		long tooSmall = vehicle(d1, new BigDecimal("1.00"));
		long s = shipment(now().plusDays(3), "REQUESTED");
		long a = app(s, d1, "PENDING", now().minusHours(1), null);

		for (long car : new long[] { othersCar, tooSmall }) {
			BusinessException e = assertThrows(BusinessException.class, () -> reviewService.select(hwaju, a, car));
			assertEquals(HttpStatus.BAD_REQUEST, e.getStatus());
			assertEquals(NO_VEHICLE, e.getMessage());
		}
		assertUnchanged(s, a);
	}

	@Test
	void REQUESTER_는_선정_거절_403_DISPATCHER_는_선정된다() {
		long requester = member(hwajuCompany, "REQUESTER");
		long dispatcher = member(hwajuCompany, "DISPATCHER");
		long s = shipment(now().plusDays(3), "REQUESTED");
		long a = app(s, d1, "PENDING", now().minusHours(1), null);

		BusinessException e = assertThrows(BusinessException.class, () -> reviewService.select(requester, a, null));
		assertEquals(HttpStatus.FORBIDDEN, e.getStatus());
		assertEquals(REVIEWER_ONLY, e.getMessage());
		BusinessException e2 = assertThrows(BusinessException.class,
				() -> reviewService.reject(requester, a, "사유"));
		assertEquals(REVIEWER_ONLY, e2.getMessage());
		assertUnchanged(s, a);

		assertEquals(ShipmentApplicationStatus.SELECTED, reviewService.select(dispatcher, a, null).application().status());
	}

	@Test
	void 개인_요청은_보낸_사람만_선정_외부인은_403() {
		long s = personal(shipment(now().plusDays(3), "REQUESTED"), park);
		long a = app(s, d1, "PENDING", now().minusHours(1), null);

		for (long outsider : new long[] { hwaju, member(hwajuCompany, "ADMIN") }) {
			BusinessException e = assertThrows(BusinessException.class, () -> reviewService.select(outsider, a, null));
			assertEquals(HttpStatus.FORBIDDEN, e.getStatus());
			assertEquals(OUTSIDER_REVIEW, e.getMessage());
		}
		assertEquals(1, reviewService.getApplicants(park, s, null).size());
		assertEquals(ShipmentApplicationStatus.SELECTED, reviewService.select(park, a, null).application().status());
	}

	@Test
	void 없는_지원서는_404() {
		for (var call : List.<Runnable>of(() -> reviewService.select(hwaju, Long.MAX_VALUE, null),
				() -> reviewService.reject(hwaju, Long.MAX_VALUE, "사유"))) {
			BusinessException e = assertThrows(BusinessException.class, call::run);
			assertEquals(HttpStatus.NOT_FOUND, e.getStatus());
			assertEquals(APP_NOT_FOUND, e.getMessage());
		}
	}

	@Test
	void 검토_중이_아니면_409_단독_요청이_이미_배차됐으면_409() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long withdrawn = app(s, d1, "WITHDRAWN", now().minusHours(1), null);
		BusinessException e = assertThrows(BusinessException.class, () -> reviewService.select(hwaju, withdrawn, null));
		assertEquals(HttpStatus.CONFLICT, e.getStatus());
		assertEquals(NOT_PENDING_SELECT, e.getMessage());

		long assigned = shipment(now().plusDays(3), "ASSIGNED");
		long a = app(assigned, d1, "PENDING", now().minusHours(1), null);
		BusinessException e2 = assertThrows(BusinessException.class, () -> reviewService.select(hwaju, a, null));
		assertEquals(HttpStatus.CONFLICT, e2.getStatus());
		assertEquals(TAKEN, e2.getMessage());
		assertEquals("PENDING", appStatus(a));
	}

	@Test
	void 조건_실패는_화주에게_400_같은_메시지_아무것도_안_바뀐다() {
		DriverRef expired = driver(LocalDate.now(SEOUL).minusDays(1));
		vehicle(expired, FIVE);
		long s1 = shipment(now().plusDays(3), "REQUESTED");
		long a1 = app(s1, expired, "PENDING", now().minusHours(1), null);
		BusinessException e = assertThrows(BusinessException.class, () -> reviewService.select(hwaju, a1, null));
		assertEquals(HttpStatus.BAD_REQUEST, e.getStatus());
		assertEquals("면허 유효기간이 지났습니다. 면허 정보를 갱신해 주세요.", e.getMessage());
		assertUnchanged(s1, a1);

		long s2 = shipment(now().minusHours(1), "REQUESTED");
		long a2 = app(s2, d1, "PENDING", now().minusHours(3), null);
		BusinessException e2 = assertThrows(BusinessException.class, () -> reviewService.select(hwaju, a2, null));
		assertEquals(HttpStatus.BAD_REQUEST, e2.getStatus());
		assertEquals("상차 시각이 지난 요청입니다.", e2.getMessage());
		assertUnchanged(s2, a2);

		// 기사 쪽에는 403 인 "인증 전" 도 화주에게는 400
		DriverRef unverified = driver(LocalDate.now(SEOUL).plusYears(3));
		vehicle(unverified, FIVE);
		long s3 = shipment(now().plusDays(3), "REQUESTED");
		long a3 = app(s3, unverified, "PENDING", now().minusHours(1), null);
		jdbc.update("update drivers set verification_status = 'NOT_APPROVED', verified_at = null where driver_id = ?",
				unverified.driverId());
		BusinessException e3 = assertThrows(BusinessException.class, () -> reviewService.select(hwaju, a3, null));
		assertEquals(HttpStatus.BAD_REQUEST, e3.getStatus());
		assertEquals("기사 인증을 완료해야 요청을 수락할 수 있습니다.", e3.getMessage());
		assertUnchanged(s3, a3);
	}

	@Test
	void 묶음_배차된_행의_지원서는_남은_가장_작은_행으로_옮겨_선정_마지막_행이면_나머지_거절_남은_행이_없으면_409() {
		UUID g = UUID.randomUUID();
		DriverRef d2 = driver(LocalDate.now(SEOUL).plusYears(3));
		DriverRef d3 = driver(LocalDate.now(SEOUL).plusYears(3));
		DriverRef d4 = driver(LocalDate.now(SEOUL).plusYears(3));
		vehicle(d2, FIVE);
		vehicle(d3, FIVE);
		vehicle(d4, FIVE);
		long rowA = grouped(shipment(now().plusDays(3), "ASSIGNED"), g);
		long rowB = grouped(shipment(now().plusDays(3), "REQUESTED"), g);
		long rowC = grouped(shipment(now().plusDays(3), "REQUESTED"), g);
		long onA = app(rowA, d1, "PENDING", now().minusHours(4), null);
		long onB = app(rowB, d2, "PENDING", now().minusHours(3), null);
		long onC = app(rowC, d3, "PENDING", now().minusHours(2), null);

		// 1) A 의 지원서 선정 → 남은 가장 작은 행 B 로 옮겨짐. C 가 남아 있으니 나머지는 그대로
		SelectResponse r1 = reviewService.select(hwaju, onA, null);
		flushClear();
		assertEquals(rowB, r1.application().shipmentId());
		assertEquals(rowB, longCol(onA, "shipment_id"));
		assertEquals("ASSIGNED", shipmentStatus(rowB));
		assertEquals(d1.driverId(), jdbc.queryForObject(
				"select driver_id from shipment_assignments where shipment_id = ?", Long.class, rowB));
		assertEquals("PENDING", appStatus(onB));
		assertEquals("PENDING", appStatus(onC));

		// 2) B 의 지원서 선정 → B 는 이제 배차됨 → C 로 옮겨짐. 남은 행 없음 → C 의 다른 지원서 자동 거절
		SelectResponse r2 = reviewService.select(hwaju, onB, null);
		flushClear();
		assertEquals(rowC, r2.application().shipmentId());
		assertEquals("ASSIGNED", shipmentStatus(rowC));
		assertEquals("REJECTED", appStatus(onC));
		assertEquals(AUTO_REJECT, strCol(onC, "rejection_reason"));
		assertEquals(1, notifications(d3, "APPLICATION_REJECTED", rowC).size());

		// 3) 그 뒤에 남은 검토 중 지원서 → 남은 행이 없으니 409
		long late = app(rowA, d4, "PENDING", now().minusHours(1), null);
		BusinessException e = assertThrows(BusinessException.class, () -> reviewService.select(hwaju, late, null));
		assertEquals(HttpStatus.CONFLICT, e.getStatus());
		assertEquals(TAKEN, e.getMessage());
		assertEquals("PENDING", appStatus(late));
	}

	@Test
	void 선정_회사_차면_운송사와_기사의_소속을_남긴다() {
		CompanyCar c = companyCar();
		long s = shipment(now().plusDays(3), "REQUESTED");
		long a = app(s, c.driver(), "PENDING", now().minusHours(1), null);

		reviewService.select(hwaju, a, null);
		flushClear();

		Map<String, Object> asg = jdbc.queryForMap("select * from shipment_assignments where shipment_id = ?", s);
		assertEquals(c.vehicleId(), ((Number) asg.get("vehicle_id")).longValue());
		assertEquals(c.companyId(), ((Number) asg.get("carrier_company_id")).longValue());
		assertEquals(c.memberId(), ((Number) asg.get("company_member_id")).longValue());
	}

	// ===== 바로 ACCEPTED 배차 (정기 우선 제안 수락 P5 가 쓸 모양, 같은 배차 생성 함수) =====

	@Test
	void 바로_ACCEPTED_배차도_회사_차면_운송사와_소속을_남긴다() {
		CompanyCar c = companyCar();
		long s = shipment(now().plusDays(3), "REQUESTED");

		long id = TestAssignments.create(em, assignmentCreator, s, c.driver().driverId(), c.vehicleId(), null,
				c.driver().userId(), AssignmentStatus.ACCEPTED);
		flushClear();

		Map<String, Object> asg = jdbc.queryForMap("select * from shipment_assignments where shipment_assignment_id = ?",
				id);
		assertEquals("ACCEPTED", asg.get("status"));
		assertNotNull(asg.get("accepted_at"));
		assertNull(asg.get("shipment_application_id"));
		assertEquals(c.driver().userId(), ((Number) asg.get("assigned_by_user_id")).longValue());
		assertEquals(c.companyId(), ((Number) asg.get("carrier_company_id")).longValue());
		assertEquals(c.memberId(), ((Number) asg.get("company_member_id")).longValue());
		assertEquals(List.of("SHIPMENT:REQUESTED>ASSIGNED", "ASSIGNMENT:->ACCEPTED"), history(s));
	}

	// ===== 거절 =====

	@Test
	void 거절은_사유_필수_500자까지() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long a = app(s, d1, "PENDING", now().minusHours(1), null);

		for (String bad : new String[] { null, "   " }) {
			BusinessException e = assertThrows(BusinessException.class, () -> reviewService.reject(hwaju, a, bad));
			assertEquals(HttpStatus.BAD_REQUEST, e.getStatus());
			assertEquals("거절 사유를 입력해 주세요.", e.getMessage());
		}
		BusinessException e = assertThrows(BusinessException.class,
				() -> reviewService.reject(hwaju, a, "가".repeat(501)));
		assertEquals(HttpStatus.BAD_REQUEST, e.getStatus());
		assertEquals("거절 사유는 500자까지 쓸 수 있습니다.", e.getMessage());
		assertEquals("PENDING", appStatus(a));
	}

	@Test
	void 거절하면_REJECTED_사유_검토자_알림_내_지원_목록에도_사유() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long a = app(s, d1, "PENDING", now().minusHours(1), null);

		ApplicationResponse r = reviewService.reject(hwaju, a, "  차량 크기가 맞지 않아요  ");
		flushClear();

		assertEquals(ShipmentApplicationStatus.REJECTED, r.status());
		assertEquals("차량 크기가 맞지 않아요", r.rejectionReason());
		assertNotNull(r.reviewedAt());
		assertEquals("REJECTED", appStatus(a));
		assertEquals(hwaju, longCol(a, "reviewed_by_user_id"));
		assertEquals("REQUESTED", shipmentStatus(s));
		List<String> n = notifications(d1, "APPLICATION_REJECTED", s);
		assertEquals(1, n.size());
		assertTrue(n.get(0).contains("차량 크기가 맞지 않아요"), n.get(0));

		MyApplicationItem mine = applicationService.getMine(d1.userId(), null, 1, 12).getContent().get(0);
		assertEquals("차량 크기가 맞지 않아요", mine.application().rejectionReason());
		assertNotNull(mine.application().reviewedAt());
	}

	@Test
	void 검토_중이_아닌_지원서_거절은_409() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long withdrawn = app(s, d1, "WITHDRAWN", now().minusHours(1), null);
		BusinessException e = assertThrows(BusinessException.class, () -> reviewService.reject(hwaju, withdrawn, "사유"));
		assertEquals(HttpStatus.CONFLICT, e.getStatus());
		assertEquals(NOT_PENDING_REJECT, e.getMessage());
	}

	// ===== 잠금 =====

	/**
	 * 잠금 확인: 테스트 트랜잭션 밖에서 기사 · 차량 · 요청 · 지원서를 커밋해 두고, 선정 트랜잭션을 열어 둔 채
	 * 다른 연결로 요청 · 지원서 · 기사 · 차량 행을 FOR SHARE NOWAIT → 모두 55P03 (잠겨 있음). 끝나면 지움.
	 * FOR UPDATE 로 시험하면 배차 INSERT 의 FK 가 거는 FOR KEY SHARE 와도 부딪혀서 서비스가 행을 잠그지 않아도 통과해 버림.
	 * FOR SHARE 는 FOR KEY SHARE 와는 부딪히지 않고 쓰기 잠금(FOR UPDATE · FOR NO KEY UPDATE · UPDATE)과만 부딪힘
	 */
	@Test
	@Transactional(propagation = Propagation.NOT_SUPPORTED)
	void 선정_중에는_요청_지원서_기사_차량_행이_잠긴다() {
		long s = shipment(now().plusDays(3), "REQUESTED");
		long a = app(s, d1, "PENDING", now().minusHours(1), null);
		try {
			new TransactionTemplate(txManager).executeWithoutResult(tx -> {
				reviewService.select(hwaju, a, null);
				em.flush();
				try (var other = Ver18Database.get().getPostgresDatabase().getConnection();
						var st = other.createStatement()) {
					other.setAutoCommit(false);
					for (String row : List.of("shipments where shipment_id = " + s,
							"shipment_applications where shipment_application_id = " + a,
							"drivers where driver_id = " + d1.driverId(), "vehicles where vehicle_id = " + v1)) {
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
			assertEquals("PENDING", appStatus(a)); // 되돌려짐
		} finally {
			jdbc.update("delete from shipment_applications where shipment_application_id = ?", a);
			jdbc.update("delete from shipments where shipment_id = ?", s);
			jdbc.update("delete from vehicles where vehicle_id = ?", v1);
			jdbc.update("delete from drivers where driver_id = ?", d1.driverId());
			jdbc.update("delete from users where user_id = ?", d1.userId());
		}
	}

	// ===== helpers =====

	private record DriverRef(long userId, long driverId, String name) {
	}

	private record CompanyCar(DriverRef driver, long vehicleId, long memberId, long companyId) {
	}

	private static LocalDateTime now() {
		return LocalDateTime.now(SEOUL).truncatedTo(ChronoUnit.MINUTES);
	}

	private void flushClear() {
		em.flush();
		em.clear();
	}

	/** 실패한 선정 · 거절 뒤: 지원서 PENDING, 배차 없음, 요청 REQUESTED, 선정 · 거절 알림 없음 */
	private void assertUnchanged(long shipmentId, long applicationId) {
		flushClear();
		assertEquals("PENDING", appStatus(applicationId));
		assertNull(strCol(applicationId, "reviewed_at"));
		assertEquals("REQUESTED", shipmentStatus(shipmentId));
		assertEquals(0, jdbc.queryForObject("select count(*) from shipment_assignments where shipment_id = ?",
				Integer.class, shipmentId));
		assertEquals(0, jdbc.queryForObject("""
				select count(*) from notifications where shipment_id = ?
				  and type in ('APPLICATION_SELECTED', 'APPLICATION_REJECTED')""", Integer.class, shipmentId));
	}

	private long userId(String email) {
		return jdbc.queryForObject("select user_id from users where email = ?", Long.class, email);
	}

	private long companyId(String businessNumber) {
		return jdbc.queryForObject("select company_id from companies where business_number = ?", Long.class,
				businessNumber);
	}

	private String appStatus(long applicationId) {
		return strCol(applicationId, "status");
	}

	private String strCol(long applicationId, String column) {
		return jdbc.queryForObject("select " + column + "::text from shipment_applications where shipment_application_id = ?",
				String.class, applicationId);
	}

	private Long longCol(long applicationId, String column) {
		return jdbc.queryForObject("select " + column + " from shipment_applications where shipment_application_id = ?",
				Long.class, applicationId);
	}

	private String shipmentStatus(long shipmentId) {
		return jdbc.queryForObject("select status from shipments where shipment_id = ?", String.class, shipmentId);
	}

	private long assignmentVehicle(long shipmentId) {
		return jdbc.queryForObject("select vehicle_id from shipment_assignments where shipment_id = ?", Long.class,
				shipmentId);
	}

	/** "SHIPMENT:REQUESTED>ASSIGNED" 처럼 기록 순서대로 (처음 생성 = from 없음 → "-") */
	private List<String> history(long shipmentId) {
		return jdbc.queryForList("""
				select target_type || ':' || coalesce(from_status, '-') || '>' || to_status
				from shipment_status_histories where shipment_id = ? order by history_id""", String.class, shipmentId);
	}

	private List<String> notifications(DriverRef d, String type, long shipmentId) {
		return jdbc.queryForList("select body from notifications where user_id = ? and type = ? and shipment_id = ?",
				String.class, d.userId(), type, shipmentId);
	}

	/** DB 규칙에 맞춘 지원서 한 행: WITHDRAWN 은 철회 시각 */
	private long app(long shipmentId, DriverRef d, String status, LocalDateTime appliedAt, Long vehicleId) {
		return jdbc.queryForObject("""
				insert into shipment_applications (shipment_id, driver_id, vehicle_id, status, applied_at, withdrawn_at)
				values (?, ?, ?, ?, ?, ?) returning shipment_application_id""", Long.class, shipmentId, d.driverId(),
				vehicleId, status, appliedAt, "WITHDRAWN".equals(status) ? appliedAt.plusMinutes(10) : null);
	}

	private DriverRef driver(LocalDate licenseExpiry) {
		int n = SEQ.incrementAndGet();
		String name = "선정기사" + n;
		Long userId = jdbc.queryForObject("""
				insert into users (email, password_hash, name, phone, phone_verified_at, is_driver, terms_agreed_at, terms_version,
				                   privacy_agreed_at, privacy_version, created_at)
				select ?, password_hash, ?, phone, phone_verified_at, true, terms_agreed_at, terms_version, privacy_agreed_at, privacy_version, localtimestamp
				from users where email = 'choi@test.com'
				returning user_id""", Long.class, "p34-" + n + "@test.com", name);
		Long driverId = jdbc.queryForObject("""
				insert into drivers (user_id, main_location, license_number, license_expiry_date, freight_certificate_number,
				                     operates_independently, verification_status, verified_at, is_drivable, created_at)
				values (?, '경기', ?, ?, ?, false, 'APPROVED', localtimestamp, true, localtimestamp)
				returning driver_id""", Long.class, userId, "P34-LIC-" + n, licenseExpiry, "P34-CERT-" + n);
		return new DriverRef(userId, driverId, name);
	}

	private long vehicle(DriverRef owner, BigDecimal tonnage) {
		return jdbc.queryForObject("""
				insert into vehicles (owner_type, owner_user_id, plate_number, vehicle_type, tonnage, has_lift,
				                      verification_status, verified_at, status, created_at)
				values ('USER', ?, ?, 'CARGO', ?, false, 'APPROVED', localtimestamp, 'AVAILABLE', localtimestamp)
				returning vehicle_id""", Long.class, owner.userId(), "P34차" + SEQ.incrementAndGet(), tonnage);
	}

	/** 한빛운수 직영 기사 + 회사 명의 차를 그 기사에게 배정 (vehicle_assignments) */
	private CompanyCar companyCar() {
		long company = companyId("2208162517");
		DriverRef d = driver(LocalDate.now(SEOUL).plusYears(3));
		Long memberId = jdbc.queryForObject("""
				insert into company_members (user_id, company_id, affiliation_type, status, requested_at, approved_at, joined_at)
				values (?, ?, 'DIRECT', 'ACTIVE', localtimestamp, localtimestamp, localtimestamp)
				returning company_member_id""", Long.class, d.userId(), company);
		jdbc.update("insert into company_member_roles (company_member_id, role) values (?, 'DRIVER')", memberId);
		Long v = jdbc.queryForObject("""
				insert into vehicles (owner_type, owner_company_id, plate_number, vehicle_type, tonnage, has_lift,
				                      verification_status, verified_at, status, created_at)
				values ('COMPANY', ?, ?, 'CARGO', ?, false, 'APPROVED', localtimestamp, 'AVAILABLE', localtimestamp)
				returning vehicle_id""", Long.class, company, "P34회사차" + SEQ.incrementAndGet(), FIVE);
		jdbc.update("""
				insert into vehicle_assignments (vehicle_id, driver_id, company_member_id, assigned_at)
				values (?, ?, ?, localtimestamp)""", v, d.driverId(), memberId);
		return new CompanyCar(d, v, memberId, company);
	}

	/** 이 회사의 ACTIVE 담당자 한 명 (역할 하나) → user_id */
	private long member(long companyId, String role) {
		int n = SEQ.incrementAndGet();
		Long userId = jdbc.queryForObject("""
				insert into users (email, password_hash, name, phone, phone_verified_at, is_requester, terms_agreed_at, terms_version,
				                   privacy_agreed_at, privacy_version, created_at)
				select ?, password_hash, ?, phone, phone_verified_at, true, terms_agreed_at, terms_version, privacy_agreed_at, privacy_version, localtimestamp
				from users where email = 'hwaju@test.com'
				returning user_id""", Long.class, "p34-m" + n + "@test.com", "담당자" + n);
		Long memberId = jdbc.queryForObject("""
				insert into company_members (user_id, company_id, status, requested_at, approved_at, joined_at)
				values (?, ?, 'ACTIVE', localtimestamp, localtimestamp, localtimestamp)
				returning company_member_id""", Long.class, userId, companyId);
		jdbc.update("insert into company_member_roles (company_member_id, role) values (?, ?)", memberId, role);
		return userId;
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
				where shipment_id = ?""", "[P34] " + id, status, pickupAt, requestedAt, requestedAt, id);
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
}
