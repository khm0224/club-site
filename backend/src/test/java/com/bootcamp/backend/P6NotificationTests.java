package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.bootcamp.backend.notification.entity.NotificationType;
import com.bootcamp.backend.notification.service.NotificationService;
import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * P6-2 알림함 (수정_단순 4-2 B4): 목록 · 안 읽은 수 · 하나 읽음 · 모두 읽음 · 남의 알림 403.
 * 테스트마다 새 회원을 만들고 그 회원에게만 알림을 보냄 → 시드 · 다른 테스트와 섞이지 않음
 */
class P6NotificationTests extends Ver18SpringTest {

	@Autowired
	private NotificationService notificationService;

	@Test
	void 목록은_최신순_안읽은수_안읽은것만_보기() throws Exception {
		User me = newUser("p6-noti-list");
		send(me, NotificationType.NOTICE, "첫 번째 알림");
		send(me, NotificationType.VERIFICATION_RESULT, "두 번째 알림");

		Res list = get("/api/notifications", me.token());
		assertEquals(200, list.status(), list.body());
		assertEquals("2", field(list.body(), "totalElements"));
		assertEquals("두 번째 알림", field(list.body(), "title"), "최신 알림이 맨 위");
		assertEquals("false", field(list.body(), "read"));

		assertEquals("2", unreadCount(me));

		String firstId = field(list.body(), "notificationId");
		assertEquals(200, post("/api/notifications/" + firstId + "/read", null, me.token()).status());
		assertEquals("1", unreadCount(me));

		Res unread = get("/api/notifications?unreadOnly=true", me.token());
		assertEquals("1", field(unread.body(), "totalElements"));
		assertEquals("첫 번째 알림", field(unread.body(), "title"));
	}

	@Test
	void 하나_읽음은_두번_눌러도_읽은_시각이_그대로() throws Exception {
		User me = newUser("p6-noti-read");
		send(me, NotificationType.NOTICE, "읽을 알림");
		String id = field(get("/api/notifications", me.token()).body(), "notificationId");

		Res first = post("/api/notifications/" + id + "/read", null, me.token());
		assertEquals(200, first.status(), first.body());
		assertEquals("true", field(first.body(), "read"));
		String readAt = field(first.body(), "readAt");
		assertNotEquals("null", readAt);

		Res again = post("/api/notifications/" + id + "/read", null, me.token());
		assertEquals(200, again.status(), again.body());
		assertEquals(readAt, field(again.body(), "readAt"));
	}

	@Test
	void 모두_읽음은_내_알림만_바꾼다() throws Exception {
		User me = newUser("p6-noti-all-me");
		User other = newUser("p6-noti-all-other");
		send(me, NotificationType.NOTICE, "내 알림 1");
		send(me, NotificationType.NOTICE, "내 알림 2");
		send(other, NotificationType.NOTICE, "남의 알림");

		Res r = post("/api/notifications/read-all", null, me.token());
		assertEquals(200, r.status(), r.body());
		assertEquals("2", field(r.body(), "count"));
		assertEquals("0", unreadCount(me));
		assertEquals("1", unreadCount(other), "다른 사람 알림은 그대로");

		Res again = post("/api/notifications/read-all", null, me.token());
		assertEquals("0", field(again.body(), "count"), "이미 다 읽었으면 0건");
	}

	@Test
	void 남의_알림은_403_없는_알림은_404() throws Exception {
		User me = newUser("p6-noti-403-me");
		User other = newUser("p6-noti-403-other");
		send(other, NotificationType.NOTICE, "남의 알림");
		String othersId = field(get("/api/notifications", other.token()).body(), "notificationId");

		Res forbidden = post("/api/notifications/" + othersId + "/read", null, me.token());
		assertEquals(403, forbidden.status(), forbidden.body());
		assertEquals("내 알림만 읽음 처리할 수 있습니다.", field(forbidden.body(), "message"));
		assertEquals("1", unreadCount(other), "403 이면 읽음 처리되지 않음");

		assertTrue(!get("/api/notifications", me.token()).body().contains("남의 알림"), "남의 알림은 목록에도 안 보임");

		Res missing = post("/api/notifications/999999999/read", null, me.token());
		assertEquals(404, missing.status(), missing.body());
	}

	@Test
	void 로그인_안하면_401() throws Exception {
		assertEquals(401, get("/api/notifications", null).status());
		assertEquals(401, get("/api/notifications/unread-count", null).status());
	}

	@Test
	void 시드_화주는_요청으로_이동할_번호가_있는_알림을_받는다() throws Exception {
		Res r = get("/api/notifications?unreadOnly=true", login("hwaju@test.com"));
		assertEquals(200, r.status(), r.body());
		assertTrue(r.body().contains("SHIPMENT_STATUS_CHANGED"), r.body());
		assertNotEquals("null", field(r.body(), "shipmentId"), "화면이 요청 상세로 이동할 수 있어야 함");
	}

	// ===== 도우미 =====

	private record User(Long userId, String token) {
	}

	private User newUser(String prefix) throws Exception {
		String email = prefix + "-" + System.nanoTime() + "@test.com";
		Res r = post("/api/auth/signup/personal", "{\"email\":\"" + email + "\",\"password\":\"password123\","
				+ "\"name\":\"P6테스트\",\"agreeTerms\":true,\"agreePrivacy\":true}", null);
		assertEquals(201, r.status(), r.body());
		String token = login(email);
		return new User(Long.valueOf(field(get("/api/users/me", token).body(), "userId")), token);
	}

	private void send(User to, NotificationType type, String title) {
		notificationService.send(to.userId(), type, title, title + " 내용", null);
	}

	private String unreadCount(User u) throws Exception {
		Res r = get("/api/notifications/unread-count", u.token());
		assertEquals(200, r.status(), r.body());
		return field(r.body(), "count");
	}
}
