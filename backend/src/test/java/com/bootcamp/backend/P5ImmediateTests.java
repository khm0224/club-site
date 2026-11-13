package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDate;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.bootcamp.backend.recurring.service.RecurringSettings;

/**
 * P5-2 규칙을 만들거나 고치거나 다시 시작한 직후 그 규칙의 오늘 ~ 3일 뒤 요청을 바로 만듦.
 * 다른 테스트는 이 동작을 꺼 두고(app.recurring.generate-on-change=false, 만들기 직후 생성이 테스트 가정을 바꾸므로)
 * 이 클래스만 실행 중에 켰다가 끝나면 다시 끔
 */
class P5ImmediateTests extends P5TestBase {

	@Autowired
	private RecurringSettings settings;

	@BeforeEach
	void turnOn() {
		settings.setGenerateOnChange(true);
	}

	@AfterEach
	void turnOff() {
		settings.setGenerateOnChange(false);
	}

	@Test
	void 규칙을_만들면_3일_안에_해당하는_날의_요청이_바로_만들어진다() throws Exception {
		LocalDate d1 = today.plusDays(1);
		LocalDate d3 = today.plusDays(3);
		LocalDate beyond = today.plusDays(5); // 3일 밖: 새벽에 만들어짐
		long template = templateWithStopsAndItems(null, null);
		String token = login("hwaju@test.com");
		Res r = post("/api/recurring", "{\"templateShipmentId\":" + template + ",\"repeatDays\":[\"" + dow(d1) + "\",\"" + dow(d3)
				+ "\",\"" + dow(beyond) + "\"],\"pickupTime\":\"09:00\",\"startDate\":\"" + d1 + "\",\"endDate\":\"" + today.plusDays(30)
				+ "\",\"vehicleCount\":2,\"excludedCargoConfirmed\":true}", token);
		String rule = field(r.body(), "recurringId");
		try {
			assertEquals(201, r.status(), r.body());
			assertTrue(field(r.body(), "message").contains("2일 치 요청을 바로 만들었습니다."), r.body());
			assertEquals(d1 + "," + d3, one("select string_agg(service_date::text, ',' order by service_date) from recurring_shipment_runs"
					+ " where recurring_id = " + rule), "내일 · 3일 뒤만, 5일 뒤는 아직");
			assertEquals("4", one("select count(*) from shipments where recurring_id = " + rule), "2일 × 2대");
			assertTrue(get("/api/requests?size=50", token).body().contains("\"shipmentId\""), "화주 목록에 바로 보임");
		} finally {
			purge(rule, template);
		}
	}

	@Test
	void 해당하는_날이_3일_안에_없으면_이유를_알리고_수정_다시_시작도_바로_반영한다() throws Exception {
		LocalDate near = today.plusDays(2);
		LocalDate far = today.plusDays(5);
		long template = templateWithStopsAndItems(null, null);
		String token = login("hwaju@test.com");
		Res created = post("/api/recurring", "{\"templateShipmentId\":" + template + ",\"repeatDays\":[\"" + dow(far) + "\"],"
				+ "\"pickupTime\":\"09:00\",\"startDate\":\"" + today.plusDays(1) + "\",\"endDate\":\"" + today.plusDays(30)
				+ "\",\"excludedCargoConfirmed\":true}", token);
		String rule = field(created.body(), "recurringId");
		try {
			assertEquals(201, created.status(), created.body());
			assertTrue(field(created.body(), "message").contains("3일 안에 해당하는 날이 없어서 요청은 새벽에 자동으로 만들어집니다."), created.body());
			assertEquals("0", one("select count(*) from recurring_shipment_runs where recurring_id = " + rule));

			// 일시 중지한 규칙은 고쳐도 안 만듦 → 다시 시작하면 만듦
			assertEquals(200, post("/api/recurring/" + rule + "/pause", null, token).status());
			Res pausedEdit = patch("/api/recurring/" + rule, "{\"repeatDays\":[\"" + dow(near) + "\"],\"pickupTime\":\"09:00\","
					+ "\"startDate\":\"" + today.plusDays(1) + "\",\"endDate\":\"" + today.plusDays(30) + "\"}", token);
			assertEquals(200, pausedEdit.status(), pausedEdit.body());
			assertEquals("0", one("select count(*) from recurring_shipment_runs where recurring_id = " + rule), "일시 중지 중에는 안 만듦");
			Res resumed = post("/api/recurring/" + rule + "/resume", null, token);
			assertEquals(200, resumed.status(), resumed.body());
			assertTrue(field(resumed.body(), "message").contains("1일 치 요청을 바로 만들었습니다."), resumed.body());
			assertEquals(near.toString(), one("select service_date::text from recurring_shipment_runs where recurring_id = " + rule));

			// 운행 중인 규칙을 고치면 새로 해당하게 된 날이 바로 만들어짐 (이미 만든 날은 건너뜀)
			LocalDate another = today.plusDays(3);
			Res edited = patch("/api/recurring/" + rule, "{\"repeatDays\":[\"" + dow(near) + "\",\"" + dow(another) + "\"],"
					+ "\"pickupTime\":\"09:00\",\"startDate\":\"" + today.plusDays(1) + "\",\"endDate\":\"" + today.plusDays(30) + "\"}", token);
			assertEquals(200, edited.status(), edited.body());
			assertTrue(field(edited.body(), "message").contains("1일 치 요청을 바로 만들었습니다."), edited.body());
			assertEquals("2", one("select count(*) from recurring_shipment_runs where recurring_id = " + rule));
		} finally {
			purge(rule, template);
		}
	}
}
