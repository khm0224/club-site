package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;

import javax.sql.DataSource;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.support.Ver18Database;

/** 최신 구조를 통합한 ver18: 테이블 29 · CHECK 155(fee: 수금 상태 · 입금 시각 2개 더함) · FK 87 · 부분 UNIQUE 15. */
class Ver18SchemaTest {

	/**
	 * ver18.sql 밖에서 서버가 처음 뜰 때 만드는 표 4개 (main/resources 의 *.sql, CREATE TABLE IF NOT EXISTS).
	 * 다른 테스트가 먼저 스프링을 띄웠는지에 따라 있거나 없어서, ver18 구조 개수에서는 뺌 (순서 따라 29 · 33 으로 흔들리던 것)
	 */
	private static final String RUNTIME_TABLES = "('company_vehicle_loans', 'company_vehicle_photos', 'company_vehicle_reservations', 'shipment_delivery_estimates')";

	private final DataSource ds = Ver18Database.get().getPostgresDatabase();

	@Test
	void 최신_ver18_구조가_맞다() throws SQLException {
		assertEquals(29, count("select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'"
				+ " and table_name not in " + RUNTIME_TABLES));
		assertEquals(155, count("select count(*) from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname='public' and c.contype='c' and c.conname like 'chk\\_%'"));
		assertEquals(87, count("select count(*) from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname='public' and c.contype='f'"
				+ " and c.conrelid::regclass::text not in " + RUNTIME_TABLES));
		assertEquals(15, count("select count(*) from pg_indexes where schemaname='public' and indexdef like 'CREATE UNIQUE INDEX%WHERE%'"
				+ " and tablename not in " + RUNTIME_TABLES));
		assertEquals(1, count("select count(*) from pg_indexes where schemaname='public' and indexname='ux_users_email_lower'"));
	}

	@Test
	void 왕복_전용_컬럼과_복귀_중복방지_인덱스가_있다() throws SQLException {
		assertEquals(1, count("select count(*) from information_schema.columns where table_schema='public'"
				+ " and table_name='shipment_cargo_items' and column_name='returns_to_origin'"
				+ " and data_type='boolean' and is_nullable='NO' and column_default='false'"));
		assertEquals(1, count("select count(*) from information_schema.columns where table_schema='public'"
				+ " and table_name='shipments' and column_name='return_at'"
				+ " and data_type='timestamp without time zone' and is_nullable='YES'"));
		assertEquals(0, count("select count(*) from pg_constraint where conrelid='public.shipments'::regclass"
				+ " and conname='chk_shipment_round_trip_return'"));
		try (Connection c = ds.getConnection(); Statement st = c.createStatement();
				ResultSet rs = st.executeQuery("select indexdef from pg_indexes where schemaname='public'"
						+ " and tablename='shipment_stop_executions' and indexname='ux_assignment_return_execution'")) {
			assertTrue(rs.next());
			String definition = rs.getString(1);
			assertTrue(definition.startsWith("CREATE UNIQUE INDEX"), definition);
			assertTrue(definition.contains("(shipment_assignment_id)"), definition);
			assertTrue(definition.contains("WHERE") && definition.contains("'RETURN'"), definition);
		}
	}

	@Test
	void 포장_10종을_두_테이블에서_저장하고_목록_밖_값은_거절한다() throws SQLException {
		String[] units = { "PALLET", "BOX", "BUNDLE", "SACK", "TON_BAG", "DRUM", "ROLL", "CRATE", "UNPACKED", "OTHER" };
		try (Connection c = ds.getConnection(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			try {
				for (String unit : units) {
					assertEquals(1, st.executeUpdate("update shipments set cargo_packaging_type='" + unit
							+ "' where shipment_id=(select min(shipment_id) from shipments)"));
					assertEquals(1, st.executeUpdate("insert into shipment_cargo_items"
							+ " (shipment_id, name, weight_kg, quantity, quantity_unit, created_at)"
							+ " select min(shipment_id), '포장 검증', 1, 1, '" + unit + "', localtimestamp from shipments"));
				}
				var shipmentSavepoint = c.setSavepoint();
				SQLException shipmentError = assertThrows(SQLException.class, () -> st.executeUpdate(
						"update shipments set cargo_packaging_type='INVALID' where shipment_id=(select min(shipment_id) from shipments)"));
				assertEquals("23514", shipmentError.getSQLState());
				c.rollback(shipmentSavepoint);
				SQLException cargoError = assertThrows(SQLException.class, () -> st.executeUpdate(
						"update shipment_cargo_items set quantity_unit='INVALID' where name='포장 검증'"));
				assertEquals("23514", cargoError.getSQLState());
			} finally {
				c.rollback();
			}
		}
	}

	@Test
	void 신고와_제재의_중복_및_기간_제약을_검증한다() throws SQLException {
		try (Connection c = ds.getConnection(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			try {
				String reportInsert = "insert into reports (reporter_user_id, reported_user_id, shipment_id,"
						+ " shipment_assignment_id, reason_code, description, created_at)"
						+ " select s.sender_user_id, d.user_id, a.shipment_id, a.shipment_assignment_id,"
						+ " 'LATE', '신고 제약 검증용 상세 내용', localtimestamp"
						+ " from shipment_assignments a join shipments s on s.shipment_id=a.shipment_id"
						+ " join drivers d on d.driver_id=a.driver_id"
						+ " where s.sender_user_id<>d.user_id order by a.shipment_assignment_id limit 1";
				assertEquals(1, st.executeUpdate(reportInsert));
				거절을_확인하고_되돌린다(c, st, reportInsert, "23505");
				거절을_확인하고_되돌린다(c, st,
						"update reports set reported_user_id=reporter_user_id", "23514");
				거절을_확인하고_되돌린다(c, st,
						"update reports set shipment_id=-1", "23503");
				String sanctionInsert = "insert into user_sanctions (user_id, report_id, sanction_type, reason,"
						+ " starts_at, created_by_user_id, created_at)"
						+ " select reported_user_id, report_id, 'BAN', '제재 검증', localtimestamp,"
						+ " reporter_user_id, localtimestamp from reports where description='신고 제약 검증용 상세 내용'";
				assertEquals(1, st.executeUpdate(sanctionInsert));
				거절을_확인하고_되돌린다(c, st, sanctionInsert, "23505");
				거절을_확인하고_되돌린다(c, st,
						"update user_sanctions set sanction_type='SUSPENSION'", "23514");
				assertEquals(1, st.executeUpdate("update user_sanctions set sanction_type='SUSPENSION',"
						+ " ends_at=starts_at+interval '7 days'"));
				거절을_확인하고_되돌린다(c, st,
						"update user_sanctions set ends_at=starts_at-interval '1 day'", "23514");
				assertEquals(1, st.executeUpdate(sanctionInsert));
			} finally {
				c.rollback();
			}
		}
	}

	private void 거절을_확인하고_되돌린다(Connection c, Statement st, String sql, String sqlState) throws SQLException {
		var savepoint = c.setSavepoint();
		SQLException error = assertThrows(SQLException.class, () -> st.executeUpdate(sql));
		assertEquals(sqlState, error.getSQLState());
		c.rollback(savepoint);
	}

	@Test
	void 시드_데이터가_들어가_있다() throws SQLException {
		assertTrue(count("select count(*) from users") > 0);
	}

	private long count(String sql) throws SQLException {
		try (Connection c = ds.getConnection(); Statement st = c.createStatement(); ResultSet rs = st.executeQuery(sql)) {
			rs.next();
			return rs.getLong(1);
		}
	}
}
