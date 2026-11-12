package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;

import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * P0 완료 기준 확인 (2차_내용 P0 완료 기준)
 * 1. 새 DB(ver18)에서 validate 를 통과해 서버가 켜짐 → 이 클래스가 뜨는 것 자체
 * 2. 로그인 · 내 정보 · 요청 목록 같은 조회 화면 API 가 ver18 DB 에서 열림
 * 3. 상태 변경 시 이력이 남음 (StatusHistoryService)
 * 4. 제약 위반 시 400 / 409
 * 시드(db/화물_ver18_seed.sql) 계정 · 요청을 씁니다. 상태를 바꾸는 테스트는 뒤 순서로.
 */
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class BackendApplicationTests extends Ver18SpringTest {

	@Test
	@Order(1)
	void 화주_조회_화면이_열린다() throws Exception {
		String token = login("hwaju@test.com");

		Res me = get("/api/users/me", token);
		assertEquals(200, me.status(), me.body());
		assertEquals("COMPANY", field(me.body(), "userType"));
		assertEquals("이화주물산", field(me.body(), "companyName"));

		Res list = get("/api/requests?size=20", token);
		assertEquals(200, list.status(), list.body());
		assertEquals(5, count(list.body(), "\"shipmentId\""), list.body());
		assertTrue(list.body().contains("\"cargoWeightKg\""), "요청 칸이 펼쳐진(평평한) JSON 이어야 함: " + list.body());

		Res summary = get("/api/requests/summary", token);
		assertEquals(200, summary.status(), summary.body());
		assertEquals("2", field(summary.body(), "requested"));
		assertEquals("1", field(summary.body(), "assigned"));
		assertEquals("1", field(summary.body(), "delivered"));
	}

	@Test
	@Order(2)
	void 화주_상세에_배차_정보가_보인다() throws Exception {
		String token = login("hwaju@test.com");
		String list = get("/api/requests?status=DELIVERED", token).body();
		String id = field(list, "shipmentId");

		Res detail = get("/api/requests/" + id, token);
		assertEquals(200, detail.status(), detail.body());
		assertEquals("DELIVERED", field(detail.body(), "status"));
		assertTrue(detail.body().contains("\"assignment\":{"), detail.body());
		assertEquals("김지입", field(detail.body(), "driverName"));
	}

	@Test
	@Order(3)
	void 기사_조회_화면이_열린다() throws Exception {
		String token = login("choi@test.com");

		Res me = get("/api/users/me", token);
		assertEquals(200, me.status(), me.body());
		assertEquals("DRIVER", field(me.body(), "userType"));

		Res open = get("/api/requests/open", token);
		assertEquals(200, open.status(), open.body());
		assertEquals(2, count(open.body(), "\"shipmentId\""), open.body());

		Res current = get("/api/assignments/current", token);
		assertEquals(200, current.status(), current.body());
		assertEquals("ACCEPTED", field(current.body(), "assignmentStatus"));

		assertEquals(200, get("/api/assignments", token).status());
		assertEquals(200, get("/api/vehicles/me", token).status());
		assertEquals(200, get("/api/verifications/me", token).status());
	}

	@Test
	@Order(4)
	void 기사_공개_상세에는_연락처가_없다() throws Exception {
		String token = login("choi@test.com");
		String id = field(get("/api/requests/open?sort=pickup", token).body(), "shipmentId");

		Res detail = get("/api/requests/open/" + id, token);
		assertEquals(200, detail.status(), detail.body());
		assertTrue(!detail.body().contains("ContactPhone"), "배차 전 연락처 비공개: " + detail.body());
	}

	@Test
	@Order(5)
	void 동의_없이_가입하면_400_동의하면_201() throws Exception {
		Res no = post("/api/auth/signup/personal",
				"{\"email\":\"p0-no@test.com\",\"password\":\"password123\",\"name\":\"동의안함\"}", null);
		assertEquals(400, no.status(), no.body());

		Res ok = post("/api/auth/signup/personal", "{\"email\":\"p0-ok@test.com\",\"password\":\"password123\","
				+ "\"name\":\"동의함\",\"agreeTerms\":true,\"agreePrivacy\":true}", null);
		assertEquals(201, ok.status(), ok.body());
		login("P0-OK@test.com"); // 이메일 대소문자 무시
	}

	@Test
	@Order(6)
	void 서버_검사가_빠진_규칙은_DB_CHECK_가_400으로_막는다() throws Exception {
		// 톤수 0.7 은 목록 밖 → P0 에는 서버 검사가 없음(P2-2 #2) → chk_shipment_required_tonnage 가 막고 400
		String token = login("hwaju@test.com");
		Res r = post("/api/requests", shipmentJson("0.7"), token);
		assertEquals(400, r.status(), r.body());
		assertEquals("입력값이 정해진 규칙에 맞지 않습니다.", field(r.body(), "message"));

		Res ok = post("/api/requests", shipmentJson("5.0"), token);
		assertEquals(201, ok.status(), ok.body());
	}

	@Test
	@Order(7)
	void 지원_선정_수락부터_하차까지_상태와_이력이_같이_바뀐다() throws Exception {
		// 시드① = 이화주물산 회사 요청 (보낸 사람 hwaju = ADMIN), 카고 5톤 → 최직영의 회사 차(카고 5톤)로 갈 수 있음
		String id = seedShipmentId("[시드①]%");
		String driver = login("choi@test.com");
		String shipper = login("hwaju@test.com");

		Res apply = post("/api/requests/" + id + "/applications", "{}", driver);
		assertEquals(201, apply.status(), apply.body());
		String applicationId = field(apply.body(), "shipmentApplicationId");

		Res select = post("/api/applications/" + applicationId + "/select", "{}", shipper);
		assertEquals(200, select.status(), select.body());
		String assignmentId = field(select.body(), "shipmentAssignmentId");

		Res again = post("/api/applications/" + applicationId + "/select", "{}", shipper);
		assertEquals(409, again.status(), "이미 배차된 요청: " + again.body());

		Res accept = post("/api/assignments/" + assignmentId + "/accept", null, driver);
		assertEquals(200, accept.status(), accept.body());
		assertEquals("ACCEPTED", field(accept.body(), "assignmentStatus"));
		Res acceptAgain = post("/api/assignments/" + assignmentId + "/accept", null, driver);
		assertEquals(409, acceptAgain.status(), "수락 대기가 아님: " + acceptAgain.body());

		assertEquals("DEPARTED", field(post("/api/assignments/" + assignmentId + "/depart", null, driver).body(), "assignmentStatus"));
		assertEquals("PICKED_UP", field(post("/api/assignments/" + assignmentId + "/pickup", null, driver).body(), "assignmentStatus"));
		Res noReceiver = post("/api/assignments/" + assignmentId + "/complete", null, driver);
		assertEquals(400, noReceiver.status(), "최종 하차는 인수자 필수: " + noReceiver.body());
		Res delivered = post("/api/assignments/" + assignmentId + "/complete", "{\"receiverName\":\"김인수\"}", driver);
		assertEquals("DELIVERED", field(delivered.body(), "assignmentStatus"));
		assertEquals("DELIVERED", field(delivered.body(), "status"));

		// 이력: 요청 REQUESTED(시드) → ASSIGNED → PICKED_UP → DELIVERED, 배차 PENDING(선정) → ACCEPTED(기사 수락) → DEPARTED → PICKED_UP → DELIVERED
		try (var c = com.bootcamp.backend.support.Ver18Database.get().getPostgresDatabase().getConnection();
				var st = c.prepareStatement("select target_type || ':' || coalesce(from_status, '-') || '>' || to_status"
						+ " from shipment_status_histories where shipment_id = ? order by history_id")) {
			st.setLong(1, Long.parseLong(id));
			var rs = st.executeQuery();
			var rows = new java.util.ArrayList<String>();
			while (rs.next()) {
				rows.add(rs.getString(1));
			}
			assertEquals(java.util.List.of("SHIPMENT:->REQUESTED", "SHIPMENT:REQUESTED>ASSIGNED", "ASSIGNMENT:->PENDING",
					"ASSIGNMENT:PENDING>ACCEPTED", "ASSIGNMENT:ACCEPTED>DEPARTED", "ASSIGNMENT:DEPARTED>PICKED_UP", "SHIPMENT:ASSIGNED>PICKED_UP",
					"ASSIGNMENT:PICKED_UP>DELIVERED", "SHIPMENT:PICKED_UP>DELIVERED"), rows);
		}
	}

	private static String seedShipmentId(String titlePattern) throws java.sql.SQLException {
		try (var c = com.bootcamp.backend.support.Ver18Database.get().getPostgresDatabase().getConnection();
				var st = c.prepareStatement("select shipment_id from shipments where title like ?")) {
			st.setString(1, titlePattern);
			var rs = st.executeQuery();
			rs.next();
			return String.valueOf(rs.getLong(1));
		}
	}

	private static String shipmentJson(String tonnage) {
		return """
				{"pickupAddress":"경기 평택시 포승읍 평택항로 100","pickupZonecode":"17711","pickupSido":"경기",
				 "pickupSigungu":"평택시","pickupLat":36.9921,"pickupLng":127.1129,
				 "pickupContactName":"박상차","pickupContactPhone":"010-4000-0001",
				 "deliveryAddress":"서울 성동구 성수이로 50","deliveryZonecode":"04790","deliverySido":"서울",
				 "deliverySigungu":"성동구","deliveryLat":37.5446,"deliveryLng":127.0557,
				 "deliveryContactName":"최하차","deliveryContactPhone":"010-4000-0002",
				 "cargoType":"GENERAL_GOODS","cargoPackagingType":"PALLET","cargoQuantity":2,"cargoWeightKg":500,
				 "cargoTemperature":"AMBIENT","excludedCargoConfirmed":true,
				 "requiredVehicleType":"CARGO","requiredTonnage":%s,"distanceKm":68,
				 "paymentMethod":"RECEIPT","pickupAt":"2099-01-01T09:00:00"}
				""".formatted(tonnage);
	}
}
