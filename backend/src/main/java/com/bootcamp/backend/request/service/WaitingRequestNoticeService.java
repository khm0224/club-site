package com.bootcamp.backend.request.service;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.notification.entity.NotificationType;
import com.bootcamp.backend.notification.service.NotificationService;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.repository.ShipmentRepository;

import lombok.RequiredArgsConstructor;

/**
 * 오래 기다리는 요청 알림. 등록 후 일정 시간(기본 24시간)이 지나도 기사가 정해지지 않은 요청은 기사 공개 목록에서 긴급 다음 순서로 올라가는데
 * (ShipmentRepository.findOpenRepresentatives), 올라간 시점에 요청한 화주에게 그 사실을 한 번 알려 줌.
 * - 알림 종류는 기존 NOTICE, 받은 사람 · 요청 · 제목이 같은 알림이 이미 있으면 다시 보내지 않음 (알림 기록으로 중복 방지, 새 DB 칸 없음)
 * - 막 올라간 요청만 대상 (올라간 지 noticeWindowMinutes 이내). 기능을 처음 켤 때 오래전 요청에 알림이 쏟아지지 않게 하고,
 *   서버가 잠깐 꺼져 있었어도 창 안이면 따라잡음
 * - 알림 내용에 기사 목록 위쪽 노출 사실과 \"운임 · 상차 시각을 다시 확인\" 안내만 담음 (다른 사람에게 보이는 정보 없음)
 */
@Service
@RequiredArgsConstructor
public class WaitingRequestNoticeService {

	public static final String TITLE = "기사를 기다리는 요청이 있어요";

	private final ShipmentRepository shipmentRepository;
	private final NotificationService notificationService;
	private final Clock clock;

	@Value("${app.open-list.boost-after-minutes:1440}")
	private long boostAfterMinutes;

	/** 이 시간(분) 안에 막 올라간 요청에만 알림. 기본 720 = 12시간 */
	@Value("${app.open-list.notice-window-minutes:720}")
	private long noticeWindowMinutes;

	/** 알림을 보낸 요청 수 */
	@Transactional
	public int notifyWaiting() {
		LocalDateTime now = LocalDateTime.now(clock);
		LocalDateTime boostBefore = now.minusMinutes(boostAfterMinutes);
		LocalDateTime windowStart = boostBefore.minusMinutes(noticeWindowMinutes);
		List<Shipment> due = shipmentRepository.findWaitingForNotice(now, boostBefore, windowStart, TITLE);
		for (Shipment s : due) {
			notificationService.send(s.getSenderUser().getUserId(), NotificationType.NOTICE, TITLE,
					"「" + titleOf(s) + "」 요청이 " + span(boostAfterMinutes)
							+ " 넘게 기사 선정을 기다리고 있어요. 기사 목록 위쪽에 먼저 보이도록 올려 두었어요. 운임이나 상차 시각을 다시 확인해 보세요.",
					s.getShipmentId());
		}
		return due.size();
	}

	private static String titleOf(Shipment s) {
		return s.getTitle() == null || s.getTitle().isBlank() ? "해당" : s.getTitle();
	}

	/** 1440 → "24시간", 90 → "90분" */
	static String span(long minutes) {
		return minutes % 60 == 0 ? (minutes / 60) + "시간" : minutes + "분";
	}
}
