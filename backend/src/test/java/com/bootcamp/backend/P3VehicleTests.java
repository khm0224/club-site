package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.support.Ver18SpringTest;

/** P3-7 차량 등록 보강 (3-3): 리프트 · 적재함 크기 입력과 수정 */
class P3VehicleTests extends Ver18SpringTest {

	/** 시드: choi(한빛운수 직영 기사)에게 배정된 한빛운수 명의 차. 리프트 없음 · 크기 없음 */
	private static final String SEED_PLATE = "경기12바3456";

	/** 내 차량 목록에서 시드 차 한 대의 JSON 조각 (같은 기사가 다른 차를 더 등록해도 이 차만 보게) */
	private String seedVehicle(String token) throws Exception {
		String list = get("/api/vehicles/me", token).body();
		int at = list.indexOf("\"plateNumber\":\"" + SEED_PLATE + "\"");
		return list.substring(list.lastIndexOf('{', at));
	}

	@Test
	void 시드_차량은_리프트_없음_크기_없음으로_내려온다() throws Exception {
		String me = seedVehicle(login("choi@test.com"));
		assertEquals("false", field(me, "hasLift"));
		assertEquals("null", field(me, "cargoLengthCm"));
		assertEquals("null", field(me, "cargoWidthCm"));
		assertEquals("null", field(me, "cargoHeightCm"));
	}

	@Test
	void 리프트와_적재함_크기를_수정하고_비워서_지울_수_있다() throws Exception {
		String token = login("choi@test.com");
		String id = field(seedVehicle(token), "vehicleId");

		Res set = patch("/api/vehicles/" + id + "/details",
				"{\"hasLift\":true,\"cargoLengthCm\":420.5,\"cargoWidthCm\":210,\"cargoHeightCm\":200}", token);
		assertEquals(200, set.status(), set.body());
		assertEquals("true", field(set.body(), "hasLift"));
		assertEquals("420.5", field(set.body(), "cargoLengthCm"));
		assertEquals("210", field(set.body(), "cargoWidthCm"));
		assertEquals("200", field(set.body(), "cargoHeightCm"));
		assertEquals(SEED_PLATE, field(set.body(), "plateNumber"), "차종 · 톤수 · 번호는 그대로");
		assertEquals("true", field(seedVehicle(token), "hasLift"), "목록에도 반영");

		// 길이만 남기고 나머지는 비움 (보낸 값으로 통째로 바꿈)
		Res part = patch("/api/vehicles/" + id + "/details", "{\"hasLift\":false,\"cargoLengthCm\":400}", token);
		assertEquals(200, part.status(), part.body());
		assertEquals("false", field(part.body(), "hasLift"));
		assertEquals("400", field(part.body(), "cargoLengthCm"));
		assertEquals("null", field(part.body(), "cargoWidthCm"));
		assertEquals("null", field(part.body(), "cargoHeightCm"));

		// 시드 상태로 되돌림 (다른 테스트가 같은 차를 씀)
		Res clear = patch("/api/vehicles/" + id + "/details", "{}", token);
		assertEquals(200, clear.status(), clear.body());
		assertEquals("null", field(clear.body(), "cargoLengthCm"));
	}

	@Test
	void 범위를_벗어난_크기는_400() throws Exception {
		String token = login("choi@test.com");
		String id = field(seedVehicle(token), "vehicleId");

		Res tall = patch("/api/vehicles/" + id + "/details", "{\"cargoHeightCm\":401}", token);
		assertEquals(400, tall.status(), tall.body());
		assertEquals("적재함 높이는 400cm 이하여야 합니다.", field(tall.body(), "message"));

		Res zero = patch("/api/vehicles/" + id + "/details", "{\"cargoLengthCm\":0}", token);
		assertEquals(400, zero.status(), zero.body());
		assertEquals("적재함 길이는 1cm 이상이어야 합니다.", field(zero.body(), "message"));
	}

	@Test
	void 남의_차량은_수정할_수_없다() throws Exception {
		String id = field(seedVehicle(login("choi@test.com")), "vehicleId");

		// kim 은 다른 차(경기34사5678)에 배정돼 있음
		Res other = patch("/api/vehicles/" + id + "/details", "{\"hasLift\":true}", login("kim@test.com"));
		assertEquals(403, other.status(), other.body());
		assertEquals("내 차량만 수정할 수 있습니다.", field(other.body(), "message"));

		Res missing = patch("/api/vehicles/999999/details", "{\"hasLift\":true}", login("choi@test.com"));
		assertEquals(404, missing.status(), missing.body());
	}

	@Test
	void 등록할_때도_리프트와_크기를_함께_저장한다() throws Exception {
		String token = login("choi@test.com");

		Res bad = post("/api/vehicles", "{\"plateNumber\":\"경기56바7890\",\"vehicleType\":\"CARGO\",\"tonnage\":2.5,"
				+ "\"cargoWidthCm\":301}", token);
		assertEquals(400, bad.status(), "범위 검사는 등록에도: " + bad.body());
		assertEquals("적재함 폭은 300cm 이하여야 합니다.", field(bad.body(), "message"));

		// 한빛운수 명의 차 (registry). 시드에 없어서 새로 등록됨
		Res ok = post("/api/vehicles", "{\"plateNumber\":\"경기56바7890\",\"vehicleType\":\"CARGO\",\"tonnage\":2.5,"
				+ "\"hasLift\":true,\"cargoLengthCm\":310,\"cargoWidthCm\":160,\"cargoHeightCm\":150}", token);
		assertEquals(201, ok.status(), ok.body());
		assertEquals("true", field(ok.body(), "hasLift"));
		assertEquals("310", field(ok.body(), "cargoLengthCm"));
		assertEquals("160", field(ok.body(), "cargoWidthCm"));
		assertEquals("150", field(ok.body(), "cargoHeightCm"));

		// 이 차는 DB 에 남으므로 운행 중지로 돌려 둠 (다른 테스트에서 지원 가능한 차로 잡히지 않게)
		String id = field(ok.body(), "vehicleId");
		assertEquals(200, patch("/api/vehicles/" + id + "/status", "{\"status\":\"INACTIVE\"}", token).status());
	}
}
