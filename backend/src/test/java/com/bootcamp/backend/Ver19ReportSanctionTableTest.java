package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Savepoint;
import java.sql.Statement;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.bootcamp.backend.support.Ver18Database;

/**
 * 3차 C1 (신고 + 제재) 테이블 reports · user_sanctions 의 DB 규칙 (db/ver19_신고_제재_테이블.sql).
 * 서버 코드가 빠뜨려도 DB 가 잘못된 값을 막는지 확인. 모든 입력은 끝나면 되돌려서(rollback) 시드를 세는 다른 테스트에 영향 없음.
 */
class Ver19ReportSanctionTableTest {

	private Connection c;
	private long shipper; // 이화주 (화주)
	private long driver; // 최직영 (기사)
	private long admin; // 관리자
	private long assignmentId;
	private long shipmentId;

	@BeforeEach
	void open() throws SQLException {
		c = Ver18Database.get().getPostgresDatabase().getConnection();
		c.setAutoCommit(false);
		shipper = one("select user_id from users where email = 'hwaju@test.com'");
		driver = one("select user_id from users where email = 'choi@test.com'");
		admin = one("select user_id from users where email = 'admin@test.com'");
		try (Statement st = c.createStatement();
				ResultSet rs = st.executeQuery("select shipment_assignment_id, shipment_id from shipment_assignments order by 1 limit 1")) {
			assertTrue(rs.next(), "시드에 배차가 있어야 함");
			assignmentId = rs.getLong(1);
			shipmentId = rs.getLong(2);
		}
	}

	@AfterEach
	void close() throws SQLException {
		c.rollback();
		c.close();
	}

	// ===== reports =====

	@Test
	void 신고_기본값은_접수이고_운송_기록과_짝이_맞아야_한다() throws SQLException {
		long id = insertReport(shipper, driver, "NO_SHOW", "약속한 곳에 오지 않았어요");
		assertEquals("RECEIVED", text("select status from reports where report_id = " + id));

		// 배차와 요청이 서로 안 맞는 짝이면 외래키가 막음 (신고자는 아직 신고한 적 없는 기사 → "한 번만" 규칙에 먼저 걸리지 않게)
		expectViolation("reports_shipment_assignment_id_shipment_id_fkey", String.format("""
				insert into reports (reporter_user_id, reported_user_id, shipment_id, shipment_assignment_id, reason_code, description, created_at)
				values (%d, %d, %d, %d, 'LATE', '많이 늦게 도착했어요', localtimestamp)""", driver, shipper, shipmentId + 100000, assignmentId));
	}

	@Test
	void 신고는_자기_자신_짧은_글_없는_사유를_DB가_막는다() throws SQLException {
		expectViolation("chk_report_not_self", reportSql(shipper, shipper, "NO_SHOW", "약속한 곳에 오지 않았어요"));
		expectViolation("chk_report_description", reportSql(shipper, driver, "NO_SHOW", "짧아요"));
		expectViolation("chk_report_description", reportSql(shipper, driver, "NO_SHOW", "          ")); // 공백만
		expectViolation("chk_report_reason", reportSql(shipper, driver, "SPAM", "없는 사유 코드입니다"));
	}

	@Test
	void 같은_배차를_한_사람이_두_번_신고할_수_없고_상대는_따로_신고할_수_있다() throws SQLException {
		insertReport(shipper, driver, "NO_SHOW", "약속한 곳에 오지 않았어요");
		expectViolation("ux_report_once", reportSql(shipper, driver, "LATE", "다시 한 번 신고합니다 두번째"));
		insertReport(driver, shipper, "PAYMENT", "운임이 약속과 달라요 확인 바랍니다"); // 반대편(기사 → 화주)은 1번 가능
	}

	@Test
	void 처리_상태와_처리자_처리_시각은_함께여야_한다() throws SQLException {
		// 처리함 · 기각인데 처리자 · 시각이 없음
		expectViolation("chk_report_handled", String.format("""
				insert into reports (reporter_user_id, reported_user_id, shipment_id, shipment_assignment_id, reason_code, description, status, created_at)
				values (%d, %d, %d, %d, 'ABUSE', '욕설을 들었습니다 확인 바랍니다', 'DISMISSED', localtimestamp)""",
				shipper, driver, shipmentId, assignmentId));
		// 접수인데 처리자가 있음
		expectViolation("chk_report_handled", String.format("""
				insert into reports (reporter_user_id, reported_user_id, shipment_id, shipment_assignment_id, reason_code, description, status, handled_by_user_id, handled_at, created_at)
				values (%d, %d, %d, %d, 'ABUSE', '욕설을 들었습니다 확인 바랍니다', 'RECEIVED', %d, localtimestamp, localtimestamp)""",
				shipper, driver, shipmentId, assignmentId, admin));
		// 올바른 기각
		exec(String.format("""
				insert into reports (reporter_user_id, reported_user_id, shipment_id, shipment_assignment_id, reason_code, description, status, handled_by_user_id, handled_at, created_at)
				values (%d, %d, %d, %d, 'ABUSE', '욕설을 들었습니다 확인 바랍니다', 'DISMISSED', %d, localtimestamp, localtimestamp)""",
				shipper, driver, shipmentId, assignmentId, admin));
	}

	// ===== user_sanctions =====

	@Test
	void 일시_정지만_끝나는_시각이_필수이고_시작보다_뒤여야_한다() throws SQLException {
		expectViolation("chk_sanction_period_required", sanctionSql(driver, "SUSPENSION", null)); // 일시 정지인데 끝 시각 없음
		expectViolation("chk_sanction_period_required", sanctionSql(driver, "WARNING", "localtimestamp + interval '7 days'")); // 경고인데 끝 시각 있음
		expectViolation("chk_sanction_period_required", sanctionSql(driver, "BAN", "localtimestamp + interval '7 days'"));
		expectViolation("chk_sanction_period", sanctionSql(driver, "SUSPENSION", "localtimestamp - interval '1 day'")); // 끝이 시작보다 앞
		expectViolation("chk_sanction_type", sanctionSql(driver, "KICK", null));
		exec(sanctionSql(driver, "SUSPENSION", "localtimestamp + interval '7 days'"));
		exec(sanctionSql(driver, "WARNING", null));
	}

	@Test
	void 유효한_영구_정지는_한_사람에_1건이고_취소하면_다시_줄_수_있다() throws SQLException {
		long first = insertSanction(driver, "BAN", null);
		expectViolation("ux_sanction_active_ban", sanctionSql(driver, "BAN", null));
		insertSanction(shipper, "BAN", null); // 다른 사람은 따로

		// 취소(취소한 관리자와 시각이 같이 있어야 함)
		expectViolation("chk_sanction_revoke", "update user_sanctions set revoked_at = localtimestamp where sanction_id = " + first);
		exec("update user_sanctions set revoked_at = localtimestamp, revoked_by_user_id = " + admin
				+ ", revoke_reason = '이의 제기가 받아들여짐' where sanction_id = " + first);
		insertSanction(driver, "BAN", null); // 취소된 뒤에는 새로 줄 수 있음
	}

	@Test
	void 이의_제기는_글과_시각이_짝이고_답글은_이의_제기_뒤에만() throws SQLException {
		long id = insertSanction(driver, "SUSPENSION", "localtimestamp + interval '7 days'");
		expectViolation("chk_sanction_appeal", "update user_sanctions set appeal_text = '억울합니다' where sanction_id = " + id);
		expectViolation("chk_sanction_appeal_reply", "update user_sanctions set appeal_reply = '유지합니다', appeal_replied_at = localtimestamp where sanction_id = " + id);
		exec("update user_sanctions set appeal_text = '억울합니다', appealed_at = localtimestamp where sanction_id = " + id);
		exec("update user_sanctions set appeal_reply = '유지합니다', appeal_replied_at = localtimestamp where sanction_id = " + id);
	}

	@Test
	void 제재는_신고_없이도_주고_신고를_가리킬_수도_있다() throws SQLException {
		insertSanction(driver, "WARNING", null); // 관리자가 직접 (report_id NULL)
		long report = insertReport(shipper, driver, "ABUSE", "욕설을 들었습니다 확인 바랍니다");
		exec(String.format("""
				insert into user_sanctions (user_id, report_id, sanction_type, reason, starts_at, created_by_user_id, created_at)
				values (%d, %d, 'WARNING', '욕설로 경고합니다', localtimestamp, %d, localtimestamp)""", driver, report, admin));
		// 없는 신고를 가리키면 외래키가 막음
		expectViolation("user_sanctions_report_id_fkey", String.format("""
				insert into user_sanctions (user_id, report_id, sanction_type, reason, starts_at, created_by_user_id, created_at)
				values (%d, %d, 'WARNING', '없는 신고', localtimestamp, %d, localtimestamp)""", driver, 999999999L, admin));
	}

	// ===== 도우미 =====

	private String reportSql(long reporter, long reported, String reason, String description) {
		return String.format("""
				insert into reports (reporter_user_id, reported_user_id, shipment_id, shipment_assignment_id, reason_code, description, created_at)
				values (%d, %d, %d, %d, '%s', '%s', localtimestamp)""", reporter, reported, shipmentId, assignmentId, reason, description);
	}

	private long insertReport(long reporter, long reported, String reason, String description) throws SQLException {
		return insertReturningId(reportSql(reporter, reported, reason, description) + " returning report_id");
	}

	private String sanctionSql(long user, String type, String endsAtExpr) {
		return String.format("""
				insert into user_sanctions (user_id, sanction_type, reason, starts_at, ends_at, created_by_user_id, created_at)
				values (%d, '%s', '테스트 사유', localtimestamp, %s, %d, localtimestamp)""",
				user, type, endsAtExpr == null ? "null" : endsAtExpr, admin);
	}

	private long insertSanction(long user, String type, String endsAtExpr) throws SQLException {
		return insertReturningId(sanctionSql(user, type, endsAtExpr) + " returning sanction_id");
	}

	private long insertReturningId(String sql) throws SQLException {
		try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery(sql)) {
			assertTrue(rs.next());
			return rs.getLong(1);
		}
	}

	private void exec(String sql) throws SQLException {
		try (Statement st = c.createStatement()) {
			st.execute(sql);
		}
	}

	/** 막혀야 하는 입력: 제약 이름이 메시지에 있어야 함. 실패한 문장만 되돌려(savepoint) 다음 확인을 이어 감 */
	private void expectViolation(String constraint, String sql) throws SQLException {
		Savepoint sp = c.setSavepoint();
		try {
			exec(sql);
			fail("막혀야 하는데 들어갔음 (" + constraint + "): " + sql);
		} catch (SQLException e) {
			assertTrue(e.getMessage() != null && e.getMessage().contains(constraint), "다른 이유로 막힘: " + e.getMessage());
		} finally {
			c.rollback(sp);
		}
	}

	private long one(String sql) throws SQLException {
		try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery(sql)) {
			assertTrue(rs.next(), sql);
			return rs.getLong(1);
		}
	}

	private String text(String sql) throws SQLException {
		try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery(sql)) {
			assertTrue(rs.next(), sql);
			return rs.getString(1);
		}
	}
}
