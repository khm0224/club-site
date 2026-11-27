package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.bootcamp.backend.request.service.WaitingRequestNoticeService;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 기사 공개 목록: 오래된 요청은 waiting 조회로 별도 노출하고 일반 목록은 선택한 정렬을 유지한다.
 * 등록 후 24시간(기본 1440분)이 지나도 기사가 정해지지 않은 요청은
 * 별도 상단 영역에서 조회한다. 해당 화주에게는 알림을 한 번만.
 * DB 변경 없음 — 등록 시각(requested_at)으로 계산. 요청의 등록 시각은 테스트가 SQL 로 과거로 돌려 만듦.
 */
class OpenListBoostTest extends ReportTestBase {

	private static final String PLAIN_TITLE = WaitingRequestNoticeService.TITLE;
	private final ObjectMapper json = new ObjectMapper();

	@Autowired
	WaitingRequestNoticeService noticeService;

	@Autowired
	Clock clock;

	@BeforeEach
	@AfterEach
	void clearNotices() {
		jdbc.update("delete from notifications where title = ?", PLAIN_TITLE);
	}

	/** 요청의 등록 시각을 minutesAgo 분 전으로 (상차 시각 · 하차 기한도 같이 정함: 등록보다 1시간 이상 뒤라는 DB 규칙 유지) */
	private void registeredMinutesAgo(String shipmentId, long minutesAgo, String pickupDate) {
		// 시각은 자바에서 서버 시계(Clock)로 계산해 넣음: DB 세션 시간대(localtimestamp)에 따라 24시간 경계가 흔들리지 않게
		LocalDateTime requestedAt = LocalDateTime.now(clock).minusMinutes(minutesAgo);
		jdbc.update("update shipments set delivery_at = null, requested_at = ?, pickup_at = ?::timestamp, "
				+ "delivery_due_at = ?::timestamp + interval '3 hours' where shipment_id = ?",
				requestedAt, pickupDate + " 09:00:00", pickupDate + " 09:00:00", Long.parseLong(shipmentId));
	}

	/** 이 요청에 대해 화주가 받은 "기사를 기다리는 요청" 알림 수 (다른 테스트가 남긴 요청에 영향받지 않게 요청 번호로 셈) */
	private int noticesFor(String... shipmentIds) {
		int n = 0;
		for (String id : shipmentIds) {
			n += jdbc.queryForObject("select count(*) from notifications where title = ? and shipment_id = ?", Integer.class, PLAIN_TITLE, Long.parseLong(id));
		}
		return n;
	}

	/** 기사 공개 목록에서 우리 요청들의 순서와 "오래 기다리는 중" 표시 */
	private record Listed(List<String> order, java.util.Map<String, Boolean> waiting) {
	}

	private Listed list(String driver, String sort, Set<String> mine) throws Exception {
		Res r = get("/api/requests/open?size=50" + (sort == null ? "" : "&sort=" + sort), driver);
		assertEquals(200, r.status(), r.body());
		JsonNode content = json.readTree(r.body()).path("data").path("content");
		List<String> order = new ArrayList<>();
		java.util.Map<String, Boolean> waiting = new java.util.HashMap<>();
		for (JsonNode item : content) {
			String id = item.path("shipmentId").asText();
			if (mine.contains(id)) {
				order.add(id);
				waiting.put(id, item.path("waitingLong").asBoolean());
			}
		}
		return new Listed(order, waiting);
	}

	@Test
	void 자동긴급은_오래된_요청이_상차12시간이내가_되는_시점에_한번_끌어올린다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		String oldUrgent = newRequest(shipper, "CARGO");
		String oldNormal = newRequest(shipper, "CARGO");
		String youngUrgent = newRequest(shipper, "CARGO");
		String fresh = newRequest(shipper, "CARGO");
		LocalDateTime now = LocalDateTime.now(clock);
		jdbc.update("update shipments set requested_at = ?, pickup_at = ?, delivery_at = null, delivery_due_at = null where shipment_id = ?",
				now.minusHours(30), now.plusHours(12).minusMinutes(1), Long.parseLong(oldUrgent));
		jdbc.update("update shipments set requested_at = ?, pickup_at = ?, delivery_at = null, delivery_due_at = null where shipment_id = ?",
				now.minusHours(30), now.plusHours(13), Long.parseLong(oldNormal));
		jdbc.update("update shipments set requested_at = ?, pickup_at = ?, delivery_at = null, delivery_due_at = null where shipment_id = ?",
				now.minusHours(20), now.plusHours(1), Long.parseLong(youngUrgent));
		registeredMinutesAgo(fresh, 5, "2099-06-01");
		Set<String> mine = Set.of(oldUrgent, oldNormal, youngUrgent, fresh);
		assertEquals(List.of(oldUrgent, fresh, youngUrgent, oldNormal), list(driver, "latest", mine).order(),
				"오래됨만 또는 긴급만으로는 끌어올리지 않고, 둘 다 충족한 1분 전 시각으로 끌어올림");
		registeredMinutesAgo(fresh, 0, "2099-06-01");
		assertEquals(List.of(fresh, oldUrgent, youngUrgent, oldNormal), list(driver, "latest", mine).order());
		assertEquals(List.of(fresh, oldUrgent, youngUrgent, oldNormal), list(driver, "latest", mine).order(),
				"다시 조회해도 끌어올린 요청이 현재 시각으로 계속 갱신되지 않음");
		for (String id : mine) cancelRequest(shipper, id);
	}

	@Test
	void 오래되고_수동긴급인_요청만_한번_끌어올리고_새로운_요청이_앞에_쌓인다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		String old = newRequest(shipper, "CARGO");
		String recent = newRequest(shipper, "CARGO");
		String due = newRequest(shipper, "CARGO");
		Set<String> mine = Set.of(old, recent, due);
		jdbc.update("update shipments set is_urgent = true where shipment_id in (?, ?)", Long.parseLong(old), Long.parseLong(due));
		registeredMinutesAgo(old, 25 * 60, "2099-06-01");
		registeredMinutesAgo(recent, 15, "2099-06-01");
		registeredMinutesAgo(due, 24 * 60 - 1, "2099-06-01");
		assertEquals(List.of(recent, old, due), list(driver, "latest", mine).order());
		registeredMinutesAgo(due, 24 * 60 + 1, "2099-06-01");
		var registered = jdbc.queryForObject("select requested_at from shipments where shipment_id = ?", java.sql.Timestamp.class, Long.parseLong(due));
		assertEquals(List.of(due, recent, old), list(driver, "latest", mine).order());
		assertEquals(registered, jdbc.queryForObject("select requested_at from shipments where shipment_id = ?", java.sql.Timestamp.class, Long.parseLong(due)), "실제 등록 시각은 덮어쓰지 않음");
		registeredMinutesAgo(recent, 0, "2099-06-01");
		assertEquals(List.of(recent, due, old), list(driver, "latest", mine).order(), "새 등록이 끌어올린 요청을 자연스럽게 밀어냄");
		registeredMinutesAgo(due, 48 * 60 + 1, "2099-06-01");
		assertEquals(List.of(recent, old, due), list(driver, "latest", mine).order(), "48시간이 지나도 반복해서 끌어올리지 않음");
		for (String id : mine) cancelRequest(shipper, id);
	}

	@Test
	void 최상단_긴급은_상차가_가장_가깝고_같으면_오래_기다린_요청이다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		String a = newRequest(shipper, "CARGO");
		String b = newRequest(shipper, "CARGO");
		String manual = newRequest(shipper, "CARGO");
		String ordinary = newRequest(shipper, "CARGO");
		LocalDateTime now = LocalDateTime.now(clock);
		for (String id : List.of(a, b)) {
			jdbc.update("update shipments set delivery_at = null, delivery_due_at = null, "
					+ "requested_at = ?, pickup_at = ? where shipment_id = ?",
					now.minusHours(id.equals(b) ? 3 : 2), now.plusHours(1), Long.parseLong(id));
		}
		// 수동 긴급이어도 상차가 더 먼 요청은 임박한 자동 긴급보다 뒤에 둔다.
		jdbc.update("update shipments set is_urgent = true where shipment_id = ?", Long.parseLong(manual));
		assertEquals(List.of(b, a, manual), list(driver, "urgent", Set.of(a, b, manual, ordinary)).order());
		Res first = get("/api/requests/open?sort=urgent&page=1&size=1", driver);
		assertEquals(200, first.status(), first.body());
		var content = json.readTree(first.body()).path("data").path("content");
		assertEquals(1, content.size());
		assertEquals(b, content.get(0).path("shipmentId").asText());
		cancelRequest(shipper, b);
		assertEquals(List.of(a, manual), list(driver, "urgent", Set.of(a, b, manual, ordinary)).order());
		cancelRequest(shipper, a);
		cancelRequest(shipper, manual);
		assertTrue(list(driver, "urgent", Set.of(a, b, manual, ordinary)).order().isEmpty());
		cancelRequest(shipper, ordinary);
	}

	@Test
	void 오래된_요청이_10건을_넘어도_최신_요청이_첫_페이지에_보인다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		List<String> old = new ArrayList<>();
		for (int i = 0; i < 12; i++) {
			String id = newRequest(shipper, "CARGO");
			old.add(id);
			registeredMinutesAgo(id, 30 * 60 + i, "2099-06-01");
		}
		String recent = newRequest(shipper, "CARGO");
		registeredMinutesAgo(recent, 1, "2099-06-02");
		Res response = get("/api/requests/open?sort=latest&page=1&size=10", driver);
		assertEquals(200, response.status(), response.body());
		var content = json.readTree(response.body()).path("data").path("content");
		assertTrue(java.util.stream.StreamSupport.stream(content.spliterator(), false)
				.anyMatch(item -> recent.equals(item.path("shipmentId").asText())));
		Res waiting = get("/api/requests/open?sort=waiting&page=1&size=3", driver);
		assertEquals(200, waiting.status(), waiting.body());
		var featured = json.readTree(waiting.body()).path("data");
		assertEquals(3, featured.path("content").size());
		assertTrue(featured.path("totalElements").asLong() >= 12);
		for (var item : featured.path("content")) assertTrue(item.path("waitingLong").asBoolean());

		for (String id : old) cancelRequest(shipper, id);
		cancelRequest(shipper, recent);
	}

	@Test
	void 일반_목록은_최신순을_유지하고_오래된_요청은_별도로_조회한다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		String a = newRequest(shipper, "CARGO"); // 30시간 전 등록, 상차 6/2
		String b = newRequest(shipper, "CARGO"); // 25시간 전 등록, 상차 6/1 (a 보다 상차가 가까움)
		String c = newRequest(shipper, "CARGO"); // 방금 등록 (가장 최근)
		String u = newRequest(shipper, "CARGO"); // 긴급, 방금 등록
		registeredMinutesAgo(a, 30 * 60, "2099-06-02");
		registeredMinutesAgo(b, 25 * 60, "2099-06-01");
		registeredMinutesAgo(c, 5, "2099-06-03");
		registeredMinutesAgo(u, 3, "2099-06-04");
		jdbc.update("update shipments set is_urgent = true where shipment_id = ?", Long.parseLong(u));
		Set<String> mine = Set.of(a, b, c, u);

		// 기본: 긴급 → 최신 요청 번호순
		Listed latest = list(driver, null, mine);
		assertEquals(List.of(u, c, b, a), latest.order(), "긴급 다음 최신순, 오래된 요청 우선 없음");
		assertTrue(latest.waiting().get(a));
		assertTrue(latest.waiting().get(b));
		assertFalse(latest.waiting().get(c));
		assertFalse(latest.waiting().get(u));

		// 별도 영역은 오래된 요청만 포함하고 일반 목록은 선택한 정렬 사용
		assertEquals(mine, Set.copyOf(list(driver, "fare", mine).order()));
		assertEquals(List.of(b, a), list(driver, "waiting", mine).order(), "별도 영역은 오래된 요청만 상차순");
		assertEquals(List.of(u, b, a, c), list(driver, "pickup", mine).order(), "상차 빠른순에서도");

		cancelRequest(shipper, a);
		cancelRequest(shipper, b);
		cancelRequest(shipper, c);
		cancelRequest(shipper, u);
	}

	@Test
	void 기준_시간_직전과_직후가_갈린다() throws Exception {
		String shipper = login("hwaju@test.com");
		String driver = login("choi@test.com");
		String justBefore = newRequest(shipper, "CARGO"); // 23시간 59분 전 → 아직
		String justAfter = newRequest(shipper, "CARGO"); // 24시간 1분 전 → 올라감
		registeredMinutesAgo(justBefore, 24 * 60 - 1, "2099-06-05");
		registeredMinutesAgo(justAfter, 24 * 60 + 1, "2099-06-06");

		Listed l = list(driver, null, Set.of(justBefore, justAfter));
		assertFalse(l.waiting().get(justBefore), "24시간이 되기 1분 전");
		assertTrue(l.waiting().get(justAfter), "24시간이 1분 지남");
		assertEquals(List.of(justBefore, justAfter), l.order(), "긴급하지 않으면 오래됐어도 원래 등록 시각순");

		cancelRequest(shipper, justBefore);
		cancelRequest(shipper, justAfter);
	}

	// ===== 화주 알림 =====

	@Test
	void 막_올라간_요청의_화주에게_알림이_한_번만_간다() throws Exception {
		String shipper = login("hwaju@test.com");
		String a = newRequest(shipper, "CARGO");
		String b = newRequest(shipper, "CARGO");
		String fresh = newRequest(shipper, "CARGO");
		String tooOld = newRequest(shipper, "CARGO");
		registeredMinutesAgo(a, 25 * 60, "2099-07-01"); // 막 올라감 (24시간 + 1시간)
		registeredMinutesAgo(b, 26 * 60, "2099-07-02");
		registeredMinutesAgo(fresh, 10, "2099-07-03"); // 아직 24시간 전
		registeredMinutesAgo(tooOld, 60 * 60, "2099-07-04"); // 올라간 지 오래(60시간 전 등록) → 이 알림 대상이 아님

		int first = noticeService.notifyWaiting();
		assertTrue(first >= 2, "a · b 는 알림 대상: " + first);
		assertEquals(1, noticesFor(a));
		assertEquals(1, noticesFor(b));
		assertEquals(0, noticesFor(fresh, tooOld), "fresh(아직 24시간 전) · tooOld(올라간 지 오래) 는 알림 대상이 아님");

		assertEquals(0, noticeService.notifyWaiting(), "두 번째 실행은 새로 보낼 것이 없음 (이미 받은 요청은 다시 안 보냄)");
		assertEquals(2, noticesFor(a, b), "중복 알림 없음");

		// 요청 번호·기준 시간은 유지하고, 오래됐다는 이유로 상단 노출을 약속하지 않음
		String body = jdbc.queryForObject("select body from notifications n join users u on u.user_id = n.user_id where u.email = 'hwaju@test.com' "
				+ "and n.title = ? and n.shipment_id = ?", String.class, PLAIN_TITLE, Long.parseLong(a));
		assertNotNull(body);
		assertTrue(body.contains("24시간이 넘었는데") && body.contains("아직 기사가 정해지지 않았어요"), body);
		assertFalse(body.contains("기사 목록 위쪽"), body);

		cancelRequest(shipper, a);
		cancelRequest(shipper, b);
		cancelRequest(shipper, fresh);
		cancelRequest(shipper, tooOld);
	}

	@Test
	void 일시_정지된_화주에게는_올라가지_않았으니_알림도_없다() throws Exception {
		String shipper = login("hwaju@test.com");
		String a = newRequest(shipper, "CARGO");
		registeredMinutesAgo(a, 25 * 60, "2099-07-05");
		suspend("hwaju@test.com", 1, 60, "약속을 어기고 연락이 안 돼 일시 정지합니다");

		noticeService.notifyWaiting();
		assertEquals(0, noticesFor(a), "정지된 화주의 공고는 목록에서 숨겨지므로 \"위쪽 노출 중\" 알림을 보내지 않음");

		cancelRequest(shipper, a);
	}

	@Test
	void 묶음은_대표_행이_바뀌어도_같은_알림이_반복되지_않는다() throws Exception {
		String shipper = login("hwaju@test.com");
		String a = newRequest(shipper, "CARGO"); // 같은 묶음의 첫째 행 = 대표
		String b = newRequest(shipper, "CARGO"); // 같은 묶음의 둘째 행
		registeredMinutesAgo(a, 25 * 60, "2099-08-01");
		registeredMinutesAgo(b, 25 * 60, "2099-08-02");
		jdbc.update("update shipments set group_id = ?::uuid where shipment_id in (?, ?)", UUID.randomUUID().toString(), Long.parseLong(a), Long.parseLong(b));

		noticeService.notifyWaiting();
		assertEquals(1, noticesFor(a, b), "묶음은 화주에게 한 번만 (대표 행 하나)");
		assertEquals(1, noticesFor(a), "대표는 번호가 가장 작은 첫째 행");

		// 대표(a)가 목록에서 빠지면(취소) 둘째 행이 대표가 되지만, 같은 묶음이 이미 알림을 받았으니 다시 보내지 않음
		jdbc.update("update shipments set status = 'CANCELLED' where shipment_id = ?", Long.parseLong(a));
		assertEquals(0, noticeService.notifyWaiting(), "대표 행이 바뀌어도 같은 알림이 반복되면 안 됨");
		assertEquals(1, noticesFor(a, b));
	}
}
