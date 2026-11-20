package com.bootcamp.backend.common.security;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.bootcamp.backend.user.entity.UserStatus;
import com.bootcamp.backend.user.repository.UserRepository;

import lombok.RequiredArgsConstructor;

/**
 * 로그인 토큰이 얼마나 남았는지 서버 콘솔에 남김 (30분마다). 서버는 로그인 상태를 저장하지 않으므로(JWT), 요청이 올 때마다
 * "누가 · 언제 만료 · 마지막 요청" 을 메모리에 적어 두었다가(계정마다 가장 최근 1개) 주기적으로 한꺼번에 출력함.
 * - 토큰 값은 기록하지 않음 (이메일 · 역할 · 만료 시각만). 서버를 끄면 기록도 사라짐
 * - 로그를 찍을 때 DB 로 한 번 확인해서, 로그아웃 · 다른 곳 로그인 · 정지된 계정의 기록은 지움 (남은 시간이 거짓으로 보이지 않게)
 * - 간격: app.jwt.log-interval (기본 PT30M). 확인용으로 PT1M 처럼 줄일 수 있음
 */
@Component
@RequiredArgsConstructor
public class TokenSessionLog {

	private static final Logger log = LoggerFactory.getLogger(TokenSessionLog.class);
	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	private static final DateTimeFormatter HM = DateTimeFormatter.ofPattern("HH:mm");

	private record Session(String email, String userType, int tokenVersion, Instant expiresAt, Instant lastSeen, boolean idle) {
	}

	private final Map<Long, Session> sessions = new ConcurrentHashMap<>();
	private final UserRepository userRepository;
	private final Clock clock;

	/** 요청마다: 이 계정의 가장 최근 토큰 상태를 적어 둠. idle = 화면이 "한참 입력 없음"이라고 알려서 연장하지 않은 요청 */
	public void touch(LoginUser user, Instant expiresAt, boolean idle) {
		sessions.put(user.userId(), new Session(user.email(), user.userType().name(), user.tokenVersion(), expiresAt,
				Instant.now(clock), idle));
	}

	/** 로그인 시간을 연장했을 때 한 줄 (연장은 계정당 보통 한 시간에 한 번이라 시끄럽지 않음) */
	public void renewed(LoginUser user, long remainingMinutesBefore, long minutesAfter) {
		log.info("[로그인 토큰] {} ({}) 로그인 시간 연장: 남은 {}분 → {}분", user.email(), user.userType(), remainingMinutesBefore, minutesAfter);
	}

	@Scheduled(fixedRateString = "${app.jwt.log-interval:PT30M}", initialDelayString = "${app.jwt.log-interval:PT30M}")
	public void logRemaining() {
		lines(Instant.now(clock)).forEach(log::info);
	}

	/** 출력할 줄들. 무효가 된 기록(로그아웃 · 다른 곳 로그인 · 정지)과 만료된 기록은 여기서 지움 */
	List<String> lines(Instant now) {
		List<String> out = new ArrayList<>();
		List<String> dropped = new ArrayList<>();
		sessions.entrySet().stream().sorted(Comparator.comparing(e -> e.getValue().email())).forEach(e -> {
			Long userId = e.getKey();
			Session s = e.getValue();
			var state = userRepository.findTokenStateByUserId(userId).orElse(null);
			if (state == null || state.getStatus() != UserStatus.ACTIVE || state.getTokenVersion() != s.tokenVersion()) {
				sessions.remove(userId, s);
				// 이유를 구분: 계정이 없어졌나 · 이용할 수 없는 상태(정지 · 탈퇴)인가 · 토큰 버전이 올라갔나(로그아웃 · 다른 곳 로그인 · 비밀번호 변경)
				String why = state == null ? "계정 없음" : state.getStatus() != UserStatus.ACTIVE ? "이용할 수 없는 계정" : "로그아웃 · 다른 곳 로그인 · 비밀번호 변경";
				dropped.add(s.email() + " (" + why + ")");
				return;
			}
			Duration left = Duration.between(now, s.expiresAt());
			if (left.isNegative() || left.isZero()) {
				sessions.remove(userId, s);
				dropped.add(s.email() + " (만료)");
				return;
			}
			long sinceSeen = Math.max(0, Duration.between(s.lastSeen(), now).toMinutes());
			out.add("  " + s.email() + " (" + s.userType() + ") 남은 " + (left.toMinutes() < 1 ? "1분 미만" : left.toMinutes() + "분")
					+ " (" + s.expiresAt().atZone(SEOUL).format(HM) + " 만료) · 마지막 요청 " + sinceSeen + "분 전"
					+ (s.idle() ? " · 화면 입력이 오래 없어 연장하지 않음" : ""));
		});
		List<String> all = new ArrayList<>();
		all.add("[로그인 토큰] " + now.atZone(SEOUL).format(HM) + " 기준 로그인 중인 계정 " + out.size() + "개");
		all.addAll(out);
		if (!dropped.isEmpty()) {
			all.add("  (정리: " + String.join(", ", dropped) + ")");
		}
		return all;
	}
}
