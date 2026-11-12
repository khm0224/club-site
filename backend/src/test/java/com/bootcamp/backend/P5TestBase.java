package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Connection;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import com.bootcamp.backend.common.util.BusinessNumbers;
import com.bootcamp.backend.support.Ver18Database;
import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * P5 정기 배송 통합 테스트 공통 도우미. 원본 요청은 시드 ①을 복사한 "틀"(경유지 · 화물 항목을 붙임)을 쓰고,
 * 테스트가 끝나면 purge 로 만든 요청 · 회차 · 예외 · 규칙 · 틀을 모두 지워서 다른 테스트의 요청 목록을 어지럽히지 않음
 */
abstract class P5TestBase extends Ver18SpringTest {

	protected final LocalDate today = LocalDate.now();

	protected static String dow(LocalDate d) {
		return d.getDayOfWeek().name().substring(0, 3);
	}

	/** 규칙을 API 로 만들고 recurringId 를 돌려줌 (hwaju 또는 틀의 주인) */
	protected String createRule(String token, long template, String days, String time, LocalDate start, LocalDate end,
			int count) throws Exception {
		Res r = post("/api/recurring", "{\"templateShipmentId\":" + template + ",\"repeatDays\":" + days + ",\"pickupTime\":\""
				+ time + "\",\"startDate\":\"" + start + "\",\"endDate\":\"" + end + "\",\"vehicleCount\":" + count
				+ ",\"excludedCargoConfirmed\":true}", token);
		assertEquals(201, r.status(), r.body());
		return field(r.body(), "recurringId");
	}

	/**
	 * 시드 ① 요청을 통째로 복사한 틀 (취소 상태라 공개 목록에 안 나옴) + 경유지 1곳(상차 2시간 뒤 도착) + 화물 항목 2개
	 * (하나는 그 경유지에 하차). senderUserId · senderCompanyId 를 주면 요청자를 그 사람으로 바꿈
	 */
	protected long templateWithStopsAndItems(String senderUserId, String senderCompanyId) throws SQLException {
		String seed = one("select shipment_id from shipments where title like '[시드①]%' order by shipment_id limit 1");
		String cols = one("select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns"
				+ " where table_schema = 'public' and table_name = 'shipments' and column_name <> 'shipment_id'");
		long id = Long.parseLong(one("insert into shipments (" + cols + ") select " + cols + " from shipments where shipment_id = "
				+ seed + " returning shipment_id"));
		// 요청자를 바꿀 때: 회사가 있으면 회사 요청, 없으면 개인 요청 (chk_shipment_requester)
		execute("update shipments set title = '[P5 틀 복사본]', status = 'CANCELLED'"
				+ (senderUserId == null ? "" : ", sender_user_id = " + senderUserId + ", created_by_user_id = " + senderUserId
						+ ", sender_company_id = " + senderCompanyId + ", request_type = '"
						+ (senderCompanyId == null ? "PERSONAL" : "COMPANY") + "'") + " where shipment_id = " + id);
		long stop = Long.parseLong(one("insert into shipment_stops (shipment_id, seq, stop_type, address, zonecode, sido, sigungu,"
				+ " lat, lng, contact_name, contact_phone, scheduled_at) select " + id + ", 1, 'DROPOFF', '경기 안성시 공도읍 1', '17500',"
				+ " '경기', '안성시', 37.0, 127.2, '경유담당', '010-1111-2222', pickup_at + interval '2 hours' from shipments"
				+ " where shipment_id = " + id + " returning stop_id"));
		execute("insert into shipment_cargo_items (shipment_id, name, weight_kg, quantity, quantity_unit, pickup_stop_id,"
				+ " delivery_stop_id, created_at) values (" + id + ", '볼트', 100, 5, 'BOX', null, " + stop + ", now()),"
				+ " (" + id + ", '너트', 50, 2, 'PALLET', null, null, now())");
		return id;
	}

	/** 만든 요청 · 회차 · 예외 · 규칙 · 틀을 지움 (외래키 순서) */
	protected void purge(String rule, long template) throws SQLException {
		String made = "select shipment_id from shipments where recurring_id = " + rule;
		execute("delete from shipment_status_histories where shipment_id in (" + made + ")");
		execute("delete from recurring_shipment_offers where shipment_id in (" + made + ")");
		execute("delete from shipment_assignments where shipment_id in (" + made + ")");
		execute("delete from shipment_applications where shipment_id in (" + made + ")");
		execute("delete from notifications where shipment_id in (" + made + ")");
		execute("delete from shipment_cargo_items where shipment_id in (" + made + ")");
		execute("delete from shipment_stops where shipment_id in (" + made + ")");
		execute("delete from shipments where recurring_id = " + rule);
		execute("delete from recurring_shipment_runs where recurring_id = " + rule);
		execute("delete from recurring_shipment_exceptions where recurring_id = " + rule);
		execute("delete from recurring_shipments where recurring_id = " + rule);
		execute("delete from shipment_cargo_items where shipment_id = " + template);
		execute("delete from shipment_stops where shipment_id = " + template);
		execute("delete from shipments where shipment_id = " + template);
	}

	protected static String randomBusinessNumber() {
		String head = String.format("%09d", Math.floorMod(System.nanoTime(), 1_000_000_000L));
		for (int last = 0; last <= 9; last++) {
			if (BusinessNumbers.isValid(head + last)) {
				return head + last;
			}
		}
		throw new AssertionError("검증번호를 못 찾음: " + head);
	}

	protected static String one(String sql) throws SQLException {
		List<String> r = rows(sql);
		assertTrue(!r.isEmpty(), "결과 없음: " + sql);
		return r.get(0);
	}

	protected static List<String> rows(String sql) throws SQLException {
		try (Connection c = Ver18Database.get().getPostgresDatabase().getConnection();
				var rs = c.createStatement().executeQuery(sql)) {
			List<String> out = new ArrayList<>();
			while (rs.next()) {
				out.add(rs.getString(1));
			}
			return out;
		}
	}

	protected static void execute(String sql) throws SQLException {
		try (Connection c = Ver18Database.get().getPostgresDatabase().getConnection()) {
			c.createStatement().execute(sql);
		}
	}
}
