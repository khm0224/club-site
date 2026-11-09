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

/** P0-1 적용 확인: 테이블 27 · CHECK 142 · 외래키 79 · 부분 UNIQUE 13 · lower(email) UNIQUE 1 */
class Ver18SchemaTest {

	private final DataSource ds = Ver18Database.get().getPostgresDatabase();

	@Test
	void ver18_구조가_문서와_같다() throws SQLException {
		assertEquals(27, count("select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'"));
		assertEquals(142, count("select count(*) from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname='public' and c.contype='c' and c.conname like 'chk\\_%'"));
		assertEquals(79, count("select count(*) from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname='public' and c.contype='f'"));
		assertEquals(13, count("select count(*) from pg_indexes where schemaname='public' and indexdef like 'CREATE UNIQUE INDEX%WHERE%'"));
		assertEquals(1, count("select count(*) from pg_indexes where schemaname='public' and indexname='ux_users_email_lower'"));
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
