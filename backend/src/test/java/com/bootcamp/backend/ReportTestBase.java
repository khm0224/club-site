package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * 신고 테스트 공통 (3차 C1). 배차는 실제 흐름(요청 등록 → 지원 → 선정 → 수락)을 API 로 따라가서 만들고,
 * 각 테스트가 끝나기 전에 운송을 끝내서(완료 확인 · 취소 · 거절) 기사의 "진행 중 3건" 한도를 안 채움.
 * reports 는 매번 비워서 하루 신고 수 · 목록이 다른 테스트에 영향 없음.
 */
abstract class ReportTestBase extends Ver18SpringTest {

	private static final AtomicInteger DAY = new AtomicInteger(10);

	@Autowired
	JdbcTemplate jdbc;

	// dev 합병 뒤 요청 등록이 카카오 길찾기를 부르므로 가짜로 바꿔 끼움 (P4RoundTripRegistrationTest 와 같은 방식, 실제 API 호출 없음)
	@org.springframework.test.context.bean.override.mockito.MockitoBean
	com.bootcamp.backend.request.service.RoadRouteService roads;

	@BeforeEach
	void mockRoadProvider() {
		org.mockito.Mockito.when(roads.fromAddresses(org.mockito.ArgumentMatchers.anyList(), org.mockito.ArgumentMatchers.anyBoolean()))
				.thenAnswer(inv -> {
					java.util.List<String> addresses = inv.getArgument(0);
					var points = addresses.stream()
							.map(a -> new com.bootcamp.backend.request.service.RoadRouteService.Point(37.5 + addresses.indexOf(a) * 0.01, 127))
							.toList();
					return new com.bootcamp.backend.request.service.RoadRouteService.AddressRoute(
							new com.bootcamp.backend.request.service.RoadRouteService.Distance(100000L, java.util.List.of(100000L)), points);
				});
	}

	@BeforeEach
	@AfterEach
	void clearReports() {
		jdbc.update("delete from user_sanctions");
		jdbc.update("delete from reports");
		// 테스트가 중간에 실패해도 다음 테스트가 기사의 "진행 중 3건" 한도에 막히지 않게: 이 테스트들이 만든 요청 · 배차를 끝냄
		jdbc.update("""
				update shipment_assignments set status = 'CANCELLED', ended_at = localtimestamp, cancellation_reason = '테스트 정리'
				where status in ('PENDING', 'ACCEPTED', 'DEPARTED', 'PICKED_UP')
				  and shipment_id in (select shipment_id from shipments where title like '[C1]%')""");
		jdbc.update("update shipments set status = 'CANCELLED' where title like '[C1]%' and status not in ('COMPLETED', 'CANCELLED')");
		jdbc.update("delete from notifications where title in ('신고가 접수됐어요', '신고 검토가 끝났어요', '경고를 받았어요', '일시 정지됐어요', '영구 정지됐어요', '제재가 취소됐어요', '이의 제기 결과가 도착했어요')");
	}

	/** 이 사람이 받은 알림 중 제목이 같은 것의 수 */
	int notifications(String email, String title) {
		return jdbc.queryForObject("select count(*) from notifications n join users u on u.user_id = n.user_id where u.email = ? and n.title = ?",
				Integer.class, email, title);
	}

	/** 요청 + 지원 + 선정까지 한 배차 (PENDING). CARGO 5톤은 choi, WING_BODY 5톤은 kim 의 차 */
	record Flow(String shipmentId, String assignmentId, String shipper, String driver) {
	}

	/** 화주가 요청 하나를 올림 (지원자 없음, REQUESTED) → 요청 번호. 테스트가 끝나기 전에 cancelRequest 로 정리할 것 */
	String newRequest(String shipperToken, String vehicleType) throws Exception {
		int day = DAY.incrementAndGet();
		String request = """
				{
				  "title": "[C1] 신고 테스트",
				  "pickupAddress": "경기 평택시 포승읍 평택항로 100", "pickupZonecode": "17711",
				  "pickupSido": "경기", "pickupSigungu": "평택시", "pickupLat": 36.9921, "pickupLng": 127.1129,
				  "pickupContactName": "박상차", "pickupContactPhone": "010-4000-0001",
				  "pickupAt": "2099-03-%02dT09:00:00",
				  "deliveryAddress": "서울 성동구 성수이로 50", "deliveryZonecode": "04790",
				  "deliverySido": "서울", "deliverySigungu": "성동구", "deliveryLat": 37.5446, "deliveryLng": 127.0557,
				  "deliveryContactName": "최하차", "deliveryContactPhone": "010-4000-0002",
				  "deliveryDueAt": "2099-03-%02dT12:00:00",
				  "cargoType": "GENERAL_GOODS", "cargoPackagingType": "PALLET", "cargoQuantity": 2, "cargoWeightKg": 500,
				  "cargoTemperature": "AMBIENT", "excludedCargoConfirmed": true,
				  "requiredVehicleType": "%s", "requiredTonnage": 5.0, "distanceKm": 80,
				  "paymentMethod": "RECEIPT"
				}
				""".formatted(day % 28 + 1, day % 28 + 1, vehicleType);
		Res created = post("/api/requests", request, shipperToken);
		assertEquals(201, created.status(), created.body());
		return field(created.body(), "shipmentId");
	}

	void cancelRequest(String shipperToken, String shipmentId) throws Exception {
		Res r = post("/api/requests/" + shipmentId + "/cancel", "{\"reason\":\"테스트 정리\"}", shipperToken);
		assertEquals(200, r.status(), r.body());
	}

	/** 요청 + 지원 + 선정까지 한 배차 (PENDING) */
	Flow selected(String shipperToken, String driverToken, String vehicleType) throws Exception {
		String shipmentId = newRequest(shipperToken, vehicleType);
		Res apply = post("/api/requests/" + shipmentId + "/applications", "{}", driverToken);
		assertEquals(201, apply.status(), apply.body());
		Res select = post("/api/applications/" + field(apply.body(), "shipmentApplicationId") + "/select", "{}",
				shipperToken);
		assertEquals(200, select.status(), select.body());
		return new Flow(shipmentId, field(select.body(), "shipmentAssignmentId"), shipperToken, driverToken);
	}

	/** 수락까지 한 배차 (ACCEPTED) */
	Flow accepted(String shipperToken, String driverToken, String vehicleType) throws Exception {
		Flow f = selected(shipperToken, driverToken, vehicleType);
		assertEquals(200, post("/api/assignments/" + f.assignmentId() + "/accept", null, driverToken).status());
		return f;
	}

	/** ACCEPTED 배차를 끝까지 (출발 → 상차 → 하차 → 화주 완료 확인) → COMPLETED. ended_at 이 채워짐 */
	void finish(Flow f) throws Exception {
		String a = f.assignmentId();
		assertEquals(200, post("/api/assignments/" + a + "/depart", null, f.driver()).status());
		assertEquals(200, post("/api/assignments/" + a + "/pickup", null, f.driver()).status());
		assertEquals(200, post("/api/assignments/" + a + "/complete", "{\"receiverName\":\"최하차\"}", f.driver()).status());
		assertEquals(200, post("/api/requests/" + f.shipmentId() + "/confirm", null, f.shipper()).status());
	}

	/** 수락 뒤 기사가 취소 (CANCELLED, 수락 시각 · 끝난 시각 둘 다 있음) */
	void cancelByDriver(Flow f) throws Exception {
		Res r = post("/api/assignments/" + f.assignmentId() + "/cancel", "{\"reason\":\"개인 사정으로 못 갑니다\"}", f.driver());
		assertEquals(200, r.status(), r.body());
	}

	/** 배차가 끝난 시각을 과거로 (시작 시각도 같이 옮김: DB 규칙 ended_at >= assigned_at) */
	void endedDaysAgo(Flow f, int days) {
		LocalDateTime now = LocalDateTime.now();
		jdbc.update("update shipment_assignments set assigned_at = ?, ended_at = ? where shipment_assignment_id = ?",
				Timestamp.valueOf(now.minusDays(days + 4)), Timestamp.valueOf(now.minusDays(days)),
				Long.parseLong(f.assignmentId()));
	}

	/**
	 * 일시 정지를 DB 에 직접 넣음 (시각 경계 · 취소 상태를 만들려고). startsMinutesAgo 분 전부터 endsInMinutes 분 뒤까지
	 * (끝이 과거면 음수). 관리자 API 로 주는 흐름은 ReportSuspensionTest 가 따로 확인
	 */
	long suspend(String email, int startsMinutesAgo, int endsInMinutes, String reason) {
		return jdbc.queryForObject("""
				insert into user_sanctions (user_id, sanction_type, reason, starts_at, ends_at, created_by_user_id, created_at)
				values (?, 'SUSPENSION', ?, localtimestamp - make_interval(mins => ?), localtimestamp + make_interval(mins => ?), ?, localtimestamp - make_interval(mins => ?))
				returning sanction_id""", Long.class, userId(email), reason, startsMinutesAgo, endsInMinutes,
				userId("admin@test.com"), startsMinutesAgo);
	}

	long userId(String email) {
		return jdbc.queryForObject("select user_id from users where email = ?", Long.class, email);
	}

	/** 신고 본문. extra 는 본문에 더 붙일 칸 (예: "\"reportedUserId\":3") */
	static String report(String assignmentId, String reason, String description, String extra) {
		return "{\"shipmentAssignmentId\":" + assignmentId + ",\"reasonCode\":\"" + reason + "\",\"description\":\""
				+ description + "\"" + (extra == null ? "" : "," + extra) + "}";
	}
}
