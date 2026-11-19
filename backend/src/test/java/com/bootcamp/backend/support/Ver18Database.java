package com.bootcamp.backend.support;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;

import javax.sql.DataSource;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;

/**
 * 테스트용 내장 PostgreSQL 16 하나를 띄우고 db/화물_ver18.sql + db/화물_ver18_seed.sql
 * + db/왕복_테스트_마이그레이션.sql + db/ver19_신고_제재_테이블.sql 을 차례로 적용합니다.
 * JVM 안에서 한 번만 만들어 여러 테스트가 같이 씁니다 (Docker 불필요).
 */
public final class Ver18Database {

	private static EmbeddedPostgres postgres;

	private Ver18Database() {
	}

	public static synchronized EmbeddedPostgres get() {
		if (postgres == null) {
			try {
				postgres = EmbeddedPostgres.builder().start();
				runScript(postgres.getPostgresDatabase(), "화물_ver18.sql");
				runScript(postgres.getPostgresDatabase(), "화물_ver18_seed.sql");
				runScript(postgres.getPostgresDatabase(), "왕복_테스트_마이그레이션.sql");
				runScript(postgres.getPostgresDatabase(), "ver19_신고_제재_테이블.sql"); // 3차 C1: reports · user_sanctions
			} catch (IOException | SQLException e) {
				throw new IllegalStateException("ver18 테스트 DB 준비 실패: " + e.getMessage(), e);
			}
		}
		return postgres;
	}

	public static String jdbcUrl() {
		return get().getJdbcUrl("postgres", "postgres");
	}

	/** db 폴더의 SQL 파일 전체를 한 번에 실행 (pgjdbc 는 여러 문장을 한 번에 보낼 수 있음) */
	public static void runScript(DataSource ds, String fileName) throws IOException, SQLException {
		String sql = Files.readString(dbDir().resolve(fileName), StandardCharsets.UTF_8);
		try (Connection c = ds.getConnection(); Statement st = c.createStatement()) {
			st.execute(sql);
		}
	}

	/** gradle 은 backend 폴더에서 테스트를 실행 → ../db */
	private static Path dbDir() {
		Path p = Path.of("..", "db");
		if (!Files.isDirectory(p)) {
			p = Path.of("db");
		}
		return p;
	}
}
