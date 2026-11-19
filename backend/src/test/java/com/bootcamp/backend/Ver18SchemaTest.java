package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;

import javax.sql.DataSource;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.support.Ver18Database;

/** ver18 + 왕복 테스트 마이그레이션 + ver19 신고 · 제재 테이블: 테이블 29 · CHECK 153 · FK 87 · 부분 UNIQUE 15. */
class Ver18SchemaTest {

	private final DataSource ds = Ver18Database.get().getPostgresDatabase();

	@Test
	void ver18에_왕복_마이그레이션과_신고_제재_테이블을_적용한_구조가_맞다() throws SQLException {
		assertEquals(29, count("select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'"));
		assertEquals(153, count("select count(*) from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname='public' and c.contype='c' and c.conname like 'chk\\_%'"));
		assertEquals(87, count("select count(*) from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname='public' and c.contype='f'"));
		assertEquals(15, count("select count(*) from pg_indexes where schemaname='public' and indexdef like 'CREATE UNIQUE INDEX%WHERE%'"));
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
