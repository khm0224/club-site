package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDate;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.bootcamp.backend.recurring.service.RecurringGenerationService;
import com.bootcamp.backend.recurring.service.RecurringOfferService;

/**
 * P5-4 정기 운송 우선 기사 제안 (수정_단순 5-2). 우선 기사 = 시드의 choi (한빛운수 직영, 5톤 카고 승인 차량 1대 → 시드 ① 틀과 맞음).
 * 다른 기사 = kim (윙바디 5톤). 요청 복사 · 정리 도우미는 P5TestBase
 */
class P5OfferTests extends P5TestBase {

	@Autowired
	private RecurringGenerationService generation;

	@Autowired
	private RecurringOfferService offerService;

	@Test
	void 우선_기사가_있으면_첫_요청에만_제안이_걸리고_알림이_가며_공개_목록에서_빠진다() throws Exception {
		LocalDate d = today.plusDays(2);
		long template = templateWithStopsAndItems(null, null);
		String rule = ruleWithPreferred(template, d, 2);
		try {
			generation.generate(d);
			String slot1 = shipmentOfSlot(rule, 1);
			String slot2 = shipmentOfSlot(rule, 2);

			assertEquals("1", one("select count(*) from recurring_shipment_offers where shipment_id = " + slot1));
			assertEquals("0", one("select count(*) from recurring_shipment_offers where shipment_id = " + slot2), "나머지 순번은 바로 공개");
			assertEquals("PENDING|true|true", one("select status || '|' || (expires_at > offered_at) || '|'"
					+ " || (expires_at <= offered_at + interval '24 hours 1 second') from recurring_shipment_offers where shipment_id = " + slot1));
			assertEquals("choi@test.com|RECURRING_OFFER|1", one("select u.email || '|' || n.type || '|' || count(*) from notifications n"
					+ " join users u on u.user_id = n.user_id where n.shipment_id = " + slot1 + " group by u.email, n.type"), "우선 기사에게 알림");

			// 다른 기사(kim)의 공개 목록: 제안이 걸린 요청은 없고 나머지 순번은 있음
			String open = get("/api/requests/open?size=50", login("kim@test.com")).body();
			assertFalse(listed(open, slot1), "제안 중인 요청은 공개 목록에서 빠짐");
			assertTrue(listed(open, slot2), "제안이 없는 요청은 그대로 공개");

			// 내 제안 목록 (choi)
			String mine = get("/api/offers/me", login("choi@test.com")).body();
			assertTrue(mine.contains("\"shipmentId\":" + slot1), mine);
			assertEquals("[]", dataOf(get("/api/offers/me", login("kim@test.com")).body()), "kim 에게는 제안 없음");
		} finally {
			purge(rule, template);
		}
	}

	@Test
	void 다른_기사는_제안_중인_요청을_수락할_수_없고_우선_기사만_수락하면_배차가_확정된다() throws Exception {
		LocalDate d = today.plusDays(2);
		long template = templateWithStopsAndItems(null, null);
		String rule = ruleWithPreferred(template, d, 1);
		try {
			generation.generate(d);
			String shipment = shipmentOfSlot(rule, 1);
			String offer = one("select offer_id from recurring_shipment_offers where shipment_id = " + shipment);

			// 다른 기사(kim)의 지원은 409 (1대 회차라 묶음에 다른 행 없음)
			Res other = post("/api/requests/" + shipment + "/applications", null, login("kim@test.com"));
			assertEquals(409, other.status(), other.body());
			assertEquals("정기 운송 우선 기사에게 먼저 제안 중인 요청입니다. 기한이 지나면 공개됩니다.", field(other.body(), "message"));
			assertEquals(403, post("/api/offers/" + offer + "/accept", null, login("kim@test.com")).status(), "남의 제안은 못 수락");

			Res ok = post("/api/offers/" + offer + "/accept", null, login("choi@test.com"));
			assertEquals(200, ok.status(), ok.body());
			String assignment = field(ok.body(), "shipmentAssignmentId");
			assertEquals("ACCEPTED|" + assignment + "|true|true", one("select status || '|' || shipment_assignment_id || '|'"
					+ " || (responded_at is not null) || '|' || (closed_at is not null) from recurring_shipment_offers where offer_id = " + offer));
			assertEquals("ASSIGNED", one("select status from shipments where shipment_id = " + shipment));
			assertEquals("ACCEPTED", one("select status from shipment_assignments where shipment_assignment_id = " + assignment));
			assertEquals("[]", dataOf(get("/api/offers/me", login("choi@test.com")).body()), "수락한 제안은 목록에서 빠짐");

			Res again = post("/api/offers/" + offer + "/accept", null, login("choi@test.com"));
			assertEquals(409, again.status(), again.body());
			assertEquals("이미 처리된 제안입니다.", field(again.body(), "message"));
		} finally {
			purge(rule, template);
		}
	}

	@Test
	void 우선_기사가_거절하면_일반_목록에_공개된다() throws Exception {
		LocalDate d = today.plusDays(2);
		long template = templateWithStopsAndItems(null, null);
		String rule = ruleWithPreferred(template, d, 1);
		try {
			generation.generate(d);
			String shipment = shipmentOfSlot(rule, 1);
			String offer = one("select offer_id from recurring_shipment_offers where shipment_id = " + shipment);
			assertFalse(listed(get("/api/requests/open?size=50", login("kim@test.com")).body(), shipment));

			assertEquals(403, post("/api/offers/" + offer + "/reject", null, login("kim@test.com")).status(), "남의 제안은 못 거절");
			Res reject = post("/api/offers/" + offer + "/reject", null, login("choi@test.com"));
			assertEquals(200, reject.status(), reject.body());
			assertEquals("REJECTED|true|true", one("select status || '|' || (responded_at is not null) || '|' || (closed_at is not null)"
					+ " from recurring_shipment_offers where offer_id = " + offer));
			assertEquals("REQUESTED", one("select status from shipments where shipment_id = " + shipment), "요청은 그대로 배차 대기");
			assertTrue(listed(get("/api/requests/open?size=50", login("kim@test.com")).body(), shipment), "거절되면 일반 목록에 공개");

			assertEquals(409, post("/api/offers/" + offer + "/reject", null, login("choi@test.com")).status());
		} finally {
			purge(rule, template);
		}
	}

	@Test
	void 응답_기한이_지나면_공개되고_닫힌다() throws Exception {
		LocalDate d = today.plusDays(2);
		long template = templateWithStopsAndItems(null, null);
		String rule = ruleWithPreferred(template, d, 1);
		try {
			generation.generate(d);
			String shipment = shipmentOfSlot(rule, 1);
			String offer = one("select offer_id from recurring_shipment_offers where shipment_id = " + shipment);

			// 기한을 지난 것으로 (아직 스케줄러가 EXPIRED 로 닫기 전)
			execute("update recurring_shipment_offers set offered_at = now() - interval '2 hours', expires_at = now() - interval '1 hour'"
					+ " where offer_id = " + offer);
			assertTrue(listed(get("/api/requests/open?size=50", login("kim@test.com")).body(), shipment), "기한이 지나면 닫히기 전에도 공개");
			assertEquals("[]", dataOf(get("/api/offers/me", login("choi@test.com")).body()), "기한 지난 제안은 내 목록에서 빠짐");
			Res late = post("/api/offers/" + offer + "/accept", null, login("choi@test.com"));
			assertEquals(409, late.status(), late.body());
			assertEquals("응답 기한이 지난 제안입니다.", field(late.body(), "message"));

			// 다른 기사는 일반 요청으로 지원할 수 있음 (409 가 아니라 조건 검사로 넘어감: kim 은 윙바디라 차량 조건 400)
			Res kim = post("/api/requests/" + shipment + "/applications", null, login("kim@test.com"));
			assertEquals(400, kim.status(), kim.body());

			// 스케줄러가 하는 일: 기한 지난 PENDING 을 EXPIRED 로
			assertTrue(offerService.expireDue() >= 1);
			assertEquals("EXPIRED|true", one("select status || '|' || (closed_at >= expires_at) from recurring_shipment_offers where offer_id = " + offer));
			assertEquals(0, offerService.expireDue(), "다시 돌려도 더 닫을 것 없음");
		} finally {
			purge(rule, template);
		}
	}

	@Test
	void 우선_기사가_없거나_쓸_수_없으면_제안_없이_바로_공개되고_화주는_제안_API를_못_쓴다() throws Exception {
		LocalDate d = today.plusDays(2);
		long template = templateWithStopsAndItems(null, null);
		String token = login("hwaju@test.com");
		String noPreferred = createRule(token, template, "[\"" + dow(d) + "\"]", "09:00", today.plusDays(1), today.plusDays(30), 1);
		try {
			generation.generate(d);
			assertEquals("0", one("select count(*) from recurring_shipment_offers o join shipments s on s.shipment_id = o.shipment_id"
					+ " where s.recurring_id = " + noPreferred), "우선 기사가 없으면 제안 없음");
			assertTrue(listed(get("/api/requests/open?size=50", login("kim@test.com")).body(), shipmentOfSlot(noPreferred, 1)));

			assertEquals(403, get("/api/offers/me", token).status(), "화주는 기사 전용 경로에 못 들어옴");
			assertEquals(401, get("/api/offers/me", null).status());
			assertEquals(404, post("/api/offers/999999/accept", null, login("choi@test.com")).status());
		} finally {
			purge(noPreferred, template);
		}
	}

	@Test
	void 화주가_제안_중인_요청을_취소하면_제안도_닫히고_기사_목록에서_사라진다() throws Exception {
		LocalDate d = today.plusDays(2);
		long template = templateWithStopsAndItems(null, null);
		String rule = ruleWithPreferred(template, d, 2);
		try {
			generation.generate(d);
			String shipment = shipmentOfSlot(rule, 1);
			String offer = one("select offer_id from recurring_shipment_offers where shipment_id = " + shipment);
			assertTrue(get("/api/offers/me", login("choi@test.com")).body().contains("\"offerId\":" + offer));

			Res cancel = post("/api/requests/" + shipment + "/cancel", null, login("hwaju@test.com"));
			assertEquals(200, cancel.status(), cancel.body());
			assertEquals("CANCELLED|true|true", one("select status || '|' || (closed_at is not null) || '|' || (responded_at is null)"
					+ " from recurring_shipment_offers where offer_id = " + offer), "제안이 취소로 닫힘 (응답 시각 없음)");
			assertEquals("[]", dataOf(get("/api/offers/me", login("choi@test.com")).body()), "취소된 요청은 기사 제안 목록에서 사라짐");
			Res late = post("/api/offers/" + offer + "/accept", null, login("choi@test.com"));
			assertEquals(409, late.status(), late.body());
			assertEquals("이미 처리된 제안입니다.", field(late.body(), "message"));

			// 제안이 없는 순번(2번)을 취소해도 문제없음
			assertEquals(200, post("/api/requests/" + shipmentOfSlot(rule, 2) + "/cancel", null, login("hwaju@test.com")).status());
		} finally {
			purge(rule, template);
		}
	}

	@Test
	void 날짜_예외_쉬기로_그날_요청이_취소되면_제안도_닫힌다() throws Exception {
		LocalDate d = today.plusDays(2);
		long template = templateWithStopsAndItems(null, null);
		String rule = ruleWithPreferred(template, d, 1);
		try {
			generation.generate(d);
			String shipment = shipmentOfSlot(rule, 1);
			String offer = one("select offer_id from recurring_shipment_offers where shipment_id = " + shipment);

			Res skip = post("/api/recurring/" + rule + "/exceptions", "{\"serviceDate\":\"" + d + "\",\"exceptionType\":\"SKIP\"}",
					login("hwaju@test.com"));
			assertEquals(201, skip.status(), skip.body());
			assertEquals("CANCELLED", one("select status from recurring_shipment_offers where offer_id = " + offer));
			assertEquals("CANCELLED", one("select status from shipments where shipment_id = " + shipment));
			assertEquals("[]", dataOf(get("/api/offers/me", login("choi@test.com")).body()));
		} finally {
			purge(rule, template);
		}
	}

	@Test
	void 요청이_배차_대기가_아니면_대기_제안이_남아_있어도_목록에서_빼고_수락도_막는다() throws Exception {
		LocalDate d = today.plusDays(2);
		long template = templateWithStopsAndItems(null, null);
		String rule = ruleWithPreferred(template, d, 1);
		try {
			generation.generate(d);
			String shipment = shipmentOfSlot(rule, 1);
			String offer = one("select offer_id from recurring_shipment_offers where shipment_id = " + shipment);

			// 다른 경로(직접 데이터 수정 등)로 요청만 취소된 상태: 제안은 아직 PENDING
			execute("update shipments set status = 'CANCELLED' where shipment_id = " + shipment);
			assertEquals("PENDING", one("select status from recurring_shipment_offers where offer_id = " + offer));
			assertEquals("[]", dataOf(get("/api/offers/me", login("choi@test.com")).body()), "배차 대기가 아닌 요청의 제안은 목록에서 뺌");
			Res late = post("/api/offers/" + offer + "/accept", null, login("choi@test.com"));
			assertEquals(409, late.status(), late.body());
			assertEquals("취소되었거나 이미 처리된 요청입니다.", field(late.body(), "message"));
		} finally {
			purge(rule, template);
		}
	}

	@Test
	void 우선_기사가_수락할_수_없는_상태면_제안_없이_바로_공개된다() throws Exception {
		LocalDate d = today.plusDays(2);
		long template = templateWithStopsAndItems(null, null);
		// kim 은 윙바디 5톤만 있어서 카고 5톤 요청을 수락할 수 없음
		String noVehicle = ruleWithPreferred(template, d, 1, "kim@test.com");
		try {
			generation.generate(d);
			String shipment = shipmentOfSlot(noVehicle, 1);
			assertEquals("0", one("select count(*) from recurring_shipment_offers where shipment_id = " + shipment),
					"맞는 승인 차량이 없는 기사에게는 제안하지 않음");
			assertTrue(listed(get("/api/requests/open?size=50", login("choi@test.com")).body(), shipment), "바로 일반 공개");
		} finally {
			purge(noVehicle, template);
		}

		// choi 가 배차 가능을 꺼 둔 경우 (끝나면 반드시 되돌림: 다른 테스트가 같은 시드 기사를 씀)
		LocalDate d2 = today.plusDays(3);
		String notDrivable = ruleWithPreferred(template(), d2, 1, "choi@test.com");
		long t2 = Long.parseLong(one("select template_shipment_id from recurring_shipments where recurring_id = " + notDrivable));
		execute("update drivers set is_drivable = false where user_id = (select user_id from users where email = 'choi@test.com')");
		try {
			generation.generate(d2);
			String shipment = shipmentOfSlot(notDrivable, 1);
			assertEquals("0", one("select count(*) from recurring_shipment_offers where shipment_id = " + shipment),
					"배차 가능을 꺼 둔 기사에게는 제안하지 않음");
			assertTrue(listed(get("/api/requests/open?size=50", login("kim@test.com")).body(), shipment));
		} finally {
			execute("update drivers set is_drivable = true where user_id = (select user_id from users where email = 'choi@test.com')");
			purge(notDrivable, t2);
		}
	}

	// ===== 새 흐름 (P3 지원 · 선정 위에서) =====

	@Test
	void 제안_수락은_배차_생성_함수로_ACCEPTED_배차와_이력을_만들고_화주에게_알린다() throws Exception {
		LocalDate d = today.plusDays(2);
		long template = templateWithStopsAndItems(null, null);
		String rule = ruleWithPreferred(template, d, 1);
		try {
			generation.generate(d);
			String shipment = shipmentOfSlot(rule, 1);
			String offer = one("select offer_id from recurring_shipment_offers where shipment_id = " + shipment);

			Res ok = post("/api/offers/" + offer + "/accept", null, login("choi@test.com"));
			assertEquals(200, ok.status(), ok.body());
			String assignment = field(ok.body(), "shipmentAssignmentId");

			// AssignmentCreator: 회사 명의 차 → 운송사 = 그 회사 + 기사의 그 회사 ACTIVE 소속, 배정한 사람 = 수락한 기사
			assertEquals("ACCEPTED|true|true|true|true|true", one("select a.status || '|' || (a.accepted_at is not null)"
					+ " || '|' || (a.driver_id = " + driverId("choi@test.com") + ") || '|' || (a.assigned_by_user_id = " + userId("choi@test.com") + ")"
					+ " || '|' || (a.carrier_company_id = (select company_id from companies where business_number = '2208162517'))"
					+ " || '|' || (a.company_member_id = (select m.company_member_id from company_members m join users u on u.user_id = m.user_id"
					+ "   where u.email = 'choi@test.com' and m.status = 'ACTIVE' and m.company_id = a.carrier_company_id))"
					+ " from shipment_assignments a where a.shipment_assignment_id = " + assignment));
			assertEquals("1|1", one("select (select count(*) from shipment_status_histories where shipment_id = " + shipment
					+ "   and target_type = 'SHIPMENT' and from_status = 'REQUESTED' and to_status = 'ASSIGNED' and changed_by_user_id = " + userId("choi@test.com") + ")"
					+ " || '|' || (select count(*) from shipment_status_histories where shipment_assignment_id = " + assignment
					+ "   and target_type = 'ASSIGNMENT' and from_status is null and to_status = 'ACCEPTED')"), "이력 2행 (요청 · 배차)");
			assertEquals("1", one("select count(*) from notifications where shipment_id = " + shipment + " and type = 'SHIPMENT_STATUS_CHANGED'"
					+ " and user_id = " + userId("hwaju@test.com")), "화주에게 수락 알림");
		} finally {
			purge(rule, template);
		}
	}

	@Test
	void 묶음에서는_제안_걸린_행만_빠지고_다른_기사는_남은_행에_지원된다() throws Exception {
		LocalDate d = today.plusDays(2);
		long template = templateWithStopsAndItems(null, null);
		execute("update shipments set required_vehicle_type = null where shipment_id = " + template); // 차종 무관 → kim 도 조건이 맞음
		String rule = ruleWithPreferred(template, d, 2);
		try {
			generation.generate(d);
			String slot1 = shipmentOfSlot(rule, 1);
			String slot2 = shipmentOfSlot(rule, 2);

			String kim = login("kim@test.com");
			String open = get("/api/requests/open?size=50", kim).body();
			assertFalse(listed(open, slot1), "제안 걸린 행은 대표가 될 수 없음");
			assertTrue(listed(open, slot2), "묶음은 제안 없는 행으로 보임");

			Res kimDetail = get("/api/requests/open/" + slot1, kim);
			assertEquals(200, kimDetail.status(), kimDetail.body());
			assertTrue(kimDetail.body().contains("\"canApply\":false"), kimDetail.body());
			assertEquals(OFFERED_TO_OTHER, field(kimDetail.body(), "blockedReason"));

			Res choiDetail = get("/api/requests/open/" + slot1, login("choi@test.com"));
			assertTrue(choiDetail.body().contains("\"canApply\":false"), choiDetail.body());
			assertEquals(OFFERED_TO_YOU, field(choiDetail.body(), "blockedReason"));

			// 묶음 지원은 제안 없는 행으로 감
			Res apply = post("/api/requests/" + slot1 + "/applications", null, kim);
			assertEquals(201, apply.status(), apply.body());
			assertEquals(slot2, field(apply.body(), "shipmentId"));
		} finally {
			purge(rule, template);
		}
	}

	@Test
	void 우선_기사도_제안_걸린_행에는_지원하지_못하고_제안으로_수락해야_한다() throws Exception {
		LocalDate d = today.plusDays(2);
		long template = templateWithStopsAndItems(null, null);
		String rule = ruleWithPreferred(template, d, 1);
		try {
			generation.generate(d);
			String shipment = shipmentOfSlot(rule, 1);
			Res apply = post("/api/requests/" + shipment + "/applications", null, login("choi@test.com"));
			assertEquals(409, apply.status(), apply.body());
			assertEquals(OFFERED_TO_YOU, field(apply.body(), "message"));
			assertEquals("0", one("select count(*) from shipment_applications where shipment_id = " + shipment));
		} finally {
			purge(rule, template);
		}
	}

	@Test
	void 제안이_걸린_동안_화주는_지원서를_선정할_수_없다() throws Exception {
		LocalDate d = today.plusDays(2);
		long template = templateWithStopsAndItems(null, null);
		String rule = ruleWithPreferred(template, d, 1);
		try {
			generation.generate(d);
			String shipment = shipmentOfSlot(rule, 1);
			// 제안 전부터 있던 지원서 (지원 API 는 이제 막으므로 직접 넣음)
			String app = one("insert into shipment_applications (shipment_id, driver_id, status, applied_at) values (" + shipment + ", "
					+ driverId("choi@test.com") + ", 'PENDING', now()) returning shipment_application_id");

			Res select = post("/api/applications/" + app + "/select", null, login("hwaju@test.com"));
			assertEquals(409, select.status(), select.body());
			assertEquals(WAITING, field(select.body(), "message"));
			assertEquals("PENDING|REQUESTED|0", one("select a.status || '|' || s.status || '|' || (select count(*) from shipment_assignments"
					+ " where shipment_id = s.shipment_id) from shipment_applications a join shipments s on s.shipment_id = a.shipment_id"
					+ " where a.shipment_application_id = " + app), "아무것도 안 바뀜");
		} finally {
			purge(rule, template);
		}
	}

	@Test
	void 제안이_걸린_동안_직접_배차는_막히고_기한이_지나면_일반_요청처럼_배차된다() throws Exception {
		LocalDate d = today.plusDays(2);
		long template = templateWithStopsAndItems(null, null);
		String rule = ruleWithPreferred(template, d, 1);
		// choi 를 이화주물산 DRIVER 소속으로도 넣음 (직접 배차 대상). 끝나면 지움
		String member = one("insert into company_members (user_id, company_id, affiliation_type, status, requested_at, approved_at, joined_at)"
				+ " values (" + userId("choi@test.com") + ", (select company_id from companies where business_number = '4567890121'),"
				+ " 'DIRECT', 'ACTIVE', now(), now(), now()) returning company_member_id");
		execute("insert into company_member_roles (company_member_id, role) values (" + member + ", 'DRIVER')");
		try {
			generation.generate(d);
			String shipment = shipmentOfSlot(rule, 1);
			String offer = one("select offer_id from recurring_shipment_offers where shipment_id = " + shipment);
			String body = "{\"driverId\":" + driverId("choi@test.com") + "}";
			String hwaju = login("hwaju@test.com");

			Res blocked = post("/api/requests/" + shipment + "/assignments", body, hwaju);
			assertEquals(409, blocked.status(), blocked.body());
			assertEquals(WAITING, field(blocked.body(), "message"));
			assertEquals("0", one("select count(*) from shipment_assignments where shipment_id = " + shipment));

			execute("update recurring_shipment_offers set offered_at = now() - interval '2 hours', expires_at = now() - interval '1 hour'"
					+ " where offer_id = " + offer);
			Res ok = post("/api/requests/" + shipment + "/assignments", body, hwaju);
			assertEquals(201, ok.status(), ok.body());
			assertEquals("PENDING|ASSIGNED", one("select a.status || '|' || s.status from shipment_assignments a"
					+ " join shipments s on s.shipment_id = a.shipment_id where a.shipment_id = " + shipment));
			assertEquals("EXPIRED", one("select status from recurring_shipment_offers where offer_id = " + offer), "기한 지난 제안은 닫힘");
		} finally {
			purge(rule, template);
			execute("delete from company_member_roles where company_member_id = " + member);
			execute("delete from company_members where company_member_id = " + member);
		}
	}

	@Test
	void 화주와_차단_관계면_제안을_수락할_수_없고_아무것도_안_바뀐다() throws Exception {
		LocalDate d = today.plusDays(2);
		long template = templateWithStopsAndItems(null, null);
		String rule = ruleWithPreferred(template, d, 1);
		String block = null;
		try {
			generation.generate(d);
			String shipment = shipmentOfSlot(rule, 1);
			String offer = one("select offer_id from recurring_shipment_offers where shipment_id = " + shipment);
			block = one("insert into user_blocks (blocker_user_id, blocked_user_id, created_at) values (" + userId("hwaju@test.com")
					+ ", " + userId("choi@test.com") + ", now()) returning block_id");

			Res accept = post("/api/offers/" + offer + "/accept", null, login("choi@test.com"));
			assertEquals(409, accept.status(), accept.body());
			assertEquals("수락할 수 없는 제안입니다.", field(accept.body(), "message"));
			assertEquals("PENDING|REQUESTED|0", one("select o.status || '|' || s.status || '|' || (select count(*) from shipment_assignments"
					+ " where shipment_id = s.shipment_id) from recurring_shipment_offers o join shipments s on s.shipment_id = o.shipment_id"
					+ " where o.offer_id = " + offer));
		} finally {
			if (block != null) {
				execute("delete from user_blocks where block_id = " + block);
			}
			purge(rule, template);
		}
	}

	@Test
	void 화주와_우선_기사가_차단_관계면_제안도_알림도_만들지_않는다() throws Exception {
		LocalDate d = today.plusDays(2);
		long template = templateWithStopsAndItems(null, null);
		String rule = ruleWithPreferred(template, d, 1);
		// 기사가 화주를 차단 (방향 상관없음)
		String block = one("insert into user_blocks (blocker_user_id, blocked_user_id, created_at) values (" + userId("choi@test.com")
				+ ", " + userId("hwaju@test.com") + ", now()) returning block_id");
		try {
			generation.generate(d);
			String shipment = shipmentOfSlot(rule, 1);
			assertEquals("0", one("select count(*) from recurring_shipment_offers where shipment_id = " + shipment), "제안 없음");
			assertEquals("0", one("select count(*) from notifications n join users u on u.user_id = n.user_id"
					+ " where u.email = 'choi@test.com' and n.type = 'RECURRING_OFFER' and n.shipment_id = " + shipment), "알림 없음");
			assertEquals("[]", dataOf(get("/api/offers/me", login("choi@test.com")).body()));
		} finally {
			execute("delete from user_blocks where block_id = " + block);
			purge(rule, template);
		}
	}

	// ===== 준비 =====

	private static final String OFFERED_TO_OTHER = "정기 운송 우선 기사에게 먼저 제안 중인 요청입니다. 기한이 지나면 공개됩니다.";
	private static final String OFFERED_TO_YOU = "우선 제안을 받은 요청입니다. 정기 제안에서 수락 · 거절해 주세요.";
	private static final String WAITING = "정기 운송 우선 기사의 응답을 기다리는 중입니다.";

	private static String userId(String email) throws Exception {
		return one("select user_id from users where email = '" + email + "'");
	}

	private static String driverId(String email) throws Exception {
		return one("select d.driver_id from drivers d join users u on u.user_id = d.user_id where u.email = '" + email + "'");
	}

	/** choi 를 우선 기사로 한 규칙 (반복 요일 = d 의 요일, 내일 ~ 30일) */
	private String ruleWithPreferred(long template, LocalDate d, int count) throws Exception {
		return ruleWithPreferred(template, d, count, "choi@test.com");
	}

	private long template() throws Exception {
		return templateWithStopsAndItems(null, null);
	}

	private String ruleWithPreferred(long template, LocalDate d, int count, String driverEmail) throws Exception {
		String driverId = one("select d.driver_id from drivers d join users u on u.user_id = d.user_id where u.email = '" + driverEmail + "'");
		Res r = post("/api/recurring", "{\"templateShipmentId\":" + template + ",\"repeatDays\":[\"" + dow(d) + "\"],\"pickupTime\":\"09:00\","
				+ "\"startDate\":\"" + today.plusDays(1) + "\",\"endDate\":\"" + today.plusDays(30) + "\",\"vehicleCount\":" + count
				+ ",\"excludedCargoConfirmed\":true}", login("hwaju@test.com"));
		assertEquals(201, r.status(), r.body());
		String rule = field(r.body(), "recurringId");
		// 제안 동작만 보는 테스트라 우선 기사는 DB 에 바로 넣음 (지정 규칙(원본 기사 · 소속 기사, REPORT 15)은 P5RuleTests 에서 봄)
		execute("update recurring_shipments set preferred_driver_id = " + driverId + " where recurring_id = " + rule);
		return rule;
	}

	private static String shipmentOfSlot(String rule, int slot) throws Exception {
		return one("select shipment_id from shipments where recurring_id = " + rule + " and recurring_slot_no = " + slot);
	}

	/** 목록 JSON 에 이 요청 번호가 있는지 */
	private static boolean listed(String json, String shipmentId) {
		return Pattern.compile("\"shipmentId\":" + shipmentId + "[,}]").matcher(json).find();
	}

	/** {"data": ...} 의 data 가 빈 배열이면 "[]" 아니면 "[...]" */
	private static String dataOf(String json) {
		String rest = json.substring(json.indexOf("\"data\":") + 7).trim();
		return rest.startsWith("[]") ? "[]" : "[...]";
	}
}
