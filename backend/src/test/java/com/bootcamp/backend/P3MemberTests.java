package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.bootcamp.backend.common.util.BusinessNumbers;
import com.bootcamp.backend.support.Ver18Database;
import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * P3-8 운송사 ADMIN 의 소속 기사 승인 · 거절 (수정_단순 4-3).
 * 소속 신청(PENDING)을 만드는 길은 아직 없어서 DB 에 직접 넣고 확인. ADMIN = 시드의 hwaju (이화주물산, 인증 완료)
 */
class P3MemberTests extends Ver18SpringTest {

	private static final String COMPANY = "4567890121";

	@Test
	void 대기_목록은_기사_신청만_보이고_상태로_걸러_볼_수_있다() throws Exception {
		Pending p = pendingDriver("p3-list");
		String admin = login("hwaju@test.com");

		Res list = get("/api/companies/me/members", admin);
		assertEquals(200, list.status(), list.body());
		assertTrue(list.body().contains(p.email()), "기본은 승인 대기");
		assertTrue(list.body().contains("\"affiliationLabel\":\"직영\""), list.body());
		assertFalse(list.body().contains("hwaju@test.com"), "담당자(ADMIN) 소속은 기사 목록이 아님");

		String active = get("/api/companies/me/members?status=ACTIVE", admin).body();
		assertFalse(active.contains(p.email()), "대기 중인 사람은 ACTIVE 목록에 없음");
		assertFalse(active.contains("hwaju@test.com"));

		Res bad = get("/api/companies/me/members?status=NOPE", admin);
		assertEquals(400, bad.status(), bad.body());
		assertEquals("상태 값이 올바르지 않습니다. (PENDING · ACTIVE · REJECTED · LEFT)", field(bad.body(), "message"));
	}

	@Test
	void 승인하면_ACTIVE_승인자와_시각이_남고_다시_처리하면_409() throws Exception {
		Pending p = pendingDriver("p3-approve");
		String admin = login("hwaju@test.com");

		Res ok = post("/api/companies/me/members/" + p.id() + "/approve", null, admin);
		assertEquals(200, ok.status(), ok.body());
		assertEquals("ACTIVE", field(ok.body(), "status"));

		long adminId = Long.parseLong(rows("select user_id from users where email = 'hwaju@test.com'").get(0));
		assertEquals(List.of("ACTIVE|true|true|" + adminId),
				rows("select status || '|' || (approved_at is not null) || '|' || (joined_at is not null) || '|'"
						+ " || approved_by_user_id from company_members where company_member_id = " + p.id()));
		assertTrue(get("/api/companies/me/members?status=ACTIVE", admin).body().contains(p.email()));
		assertFalse(get("/api/companies/me/members", admin).body().contains(p.email()), "처리되면 대기 목록에서 빠짐");

		Res again = post("/api/companies/me/members/" + p.id() + "/approve", null, admin);
		assertEquals(409, again.status(), again.body());
		assertEquals("이미 처리된 신청입니다.", field(again.body(), "message"));
		Res reject = post("/api/companies/me/members/" + p.id() + "/reject", "{\"reason\":\"늦었음\"}", admin);
		assertEquals(409, reject.status(), "승인한 뒤에는 거절도 안 됨: " + reject.body());
	}

	@Test
	void 거절은_사유가_필요하고_사유가_남는다() throws Exception {
		Pending p = pendingDriver("p3-reject");
		String admin = login("hwaju@test.com");

		Res blank = post("/api/companies/me/members/" + p.id() + "/reject", "{\"reason\":\"   \"}", admin);
		assertEquals(400, blank.status(), blank.body());
		assertEquals("거절 사유를 입력해 주세요.", field(blank.body(), "message"));
		Res none = post("/api/companies/me/members/" + p.id() + "/reject", "{}", admin);
		assertEquals(400, none.status(), none.body());
		assertEquals(List.of("PENDING"), rows("select status from company_members where company_member_id = " + p.id()),
				"검사에 걸리면 아무것도 안 바뀜");

		Res ok = post("/api/companies/me/members/" + p.id() + "/reject", "{\"reason\":\" 소속 확인이 안 됩니다 \"}", admin);
		assertEquals(200, ok.status(), ok.body());
		assertEquals("REJECTED", field(ok.body(), "status"));
		assertEquals("소속 확인이 안 됩니다", field(ok.body(), "rejectionReason"), "앞뒤 공백은 뺌");
		assertEquals(List.of("REJECTED|소속 확인이 안 됩니다|false"),
				rows("select status || '|' || rejection_reason || '|' || (joined_at is not null)"
						+ " from company_members where company_member_id = " + p.id()));
		assertTrue(get("/api/companies/me/members?status=REJECTED", admin).body().contains(p.email()));

		Res again = post("/api/companies/me/members/" + p.id() + "/approve", null, admin);
		assertEquals(409, again.status(), again.body());
	}

	@Test
	void 관리자가_아니거나_인증_전_회사이거나_남의_회사_신청은_못_본다() throws Exception {
		Pending p = pendingDriver("p3-guard");

		// 기사 계정: 경로 자체가 화주 전용
		assertEquals(403, get("/api/companies/me/members", login("choi@test.com")).status());
		// 로그인 안 함
		assertEquals(401, get("/api/companies/me/members", null).status());

		// 가입만 한 회사 화주: ADMIN 이지만 회사 인증 전
		String unverified = signupCompany("p3-unverified");
		Res early = get("/api/companies/me/members", unverified);
		assertEquals(403, early.status(), early.body());
		assertEquals("회사 인증이 끝난 뒤에 이용할 수 있습니다.", field(early.body(), "message"));

		// 인증이 끝난 다른 회사의 ADMIN: 이화주물산의 신청은 있는지도 알려 주지 않음 (404)
		String otherEmail = "p3-other-" + System.nanoTime() + "@test.com";
		signupCompany(otherEmail, "다른물산");
		execute("update companies set verification_status = 'APPROVED', verified_at = now()"
				+ " where company_id = (select m.company_id from company_members m join users u on u.user_id = m.user_id"
				+ " where u.email = '" + otherEmail + "')");
		String other = login(otherEmail);
		assertEquals(200, get("/api/companies/me/members", other).status());
		assertFalse(get("/api/companies/me/members", other).body().contains(p.email()), "남의 회사 신청은 목록에도 없음");
		Res cross = post("/api/companies/me/members/" + p.id() + "/approve", null, other);
		assertEquals(404, cross.status(), cross.body());
		assertEquals(List.of("PENDING"), rows("select status from company_members where company_member_id = " + p.id()));

		// 없는 번호
		assertEquals(404, post("/api/companies/me/members/999999/approve", null, login("hwaju@test.com")).status());
	}

	// ===== 준비 =====

	private record Pending(long id, String email) {
	}

	/** 새 기사 계정 + 이화주물산 직영 소속 신청(PENDING, DRIVER 역할). 시드의 기사 소속은 건드리지 않음 */
	private Pending pendingDriver(String prefix) throws Exception {
		String email = prefix + "-" + System.nanoTime() + "@test.com";
		Res signup = post("/api/auth/signup/driver", "{\"email\":\"" + email + "\",\"password\":\"password123\","
				+ "\"name\":\"신청기사\",\"licenseNumber\":\"11-" + System.nanoTime() % 1_000_000
				+ "\",\"agreeTerms\":true,\"agreePrivacy\":true}", null);
		assertEquals(201, signup.status(), signup.body());
		long id = Long.parseLong(rows("insert into company_members (user_id, company_id, affiliation_type, status, requested_at)"
				+ " select u.user_id, c.company_id, 'DIRECT', 'PENDING', now() from users u, companies c"
				+ " where u.email = '" + email + "' and c.business_number = '" + COMPANY
				+ "' returning company_member_id").get(0));
		execute("insert into company_member_roles (company_member_id, role) values (" + id + ", 'DRIVER')");
		return new Pending(id, email);
	}

	private String signupCompany(String prefix) throws Exception {
		String email = prefix + "-" + System.nanoTime() + "@test.com";
		signupCompany(email, "미인증물산");
		return login(email);
	}

	private void signupCompany(String email, String companyName) throws Exception {
		Res signup = post("/api/auth/signup/company", "{\"email\":\"" + email + "\",\"password\":\"password123\","
				+ "\"name\":\"가입화주\",\"phone\":\"010-1234-5678\",\"companyName\":\"" + companyName
				+ "\",\"businessNumber\":\"" + randomBusinessNumber() + "\",\"agreeTerms\":true,\"agreePrivacy\":true}",
				null);
		assertEquals(201, signup.status(), signup.body());
	}

	/** 앞 9자리는 매번 다르게, 마지막 자리는 검증번호가 맞는 값으로 (BusinessNumbers.isValid) */
	private static String randomBusinessNumber() {
		String head = String.format("%09d", Math.floorMod(System.nanoTime(), 1_000_000_000L));
		for (int last = 0; last <= 9; last++) {
			if (BusinessNumbers.isValid(head + last)) {
				return head + last;
			}
		}
		throw new AssertionError("검증번호를 못 찾음: " + head);
	}

	private static List<String> rows(String sql) throws SQLException {
		try (Connection c = Ver18Database.get().getPostgresDatabase().getConnection();
				var rs = c.createStatement().executeQuery(sql)) {
			List<String> out = new ArrayList<>();
			while (rs.next()) {
				out.add(rs.getString(1));
			}
			return out;
		}
	}

	private static void execute(String sql) throws SQLException {
		try (Connection c = Ver18Database.get().getPostgresDatabase().getConnection()) {
			c.createStatement().execute(sql);
		}
	}
}
