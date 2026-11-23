package com.bootcamp.backend.request.service;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.bootcamp.backend.notification.entity.NotificationType;
import com.bootcamp.backend.notification.service.NotificationService;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.repository.ShipmentRepository;

import lombok.RequiredArgsConstructor;

/**
 * 오래 기다리는 요청 알림. 등록 후 일정 시간(기본 24시간)이 지나도 기사가 정해지지 않은 요청은 기사 공개 목록에서 긴급 다음 순서로 올라가는데
 * (ShipmentRepository.findOpenRepresentatives), 올라간 시점에 요청한 화주에게 그 사실을 한 번 알려 줌.
 * - 알림 종류는 기존 NOTICE. 같은 요청(묶음이면 같은 묶음)에 같은 제목의 알림이 이미 있으면 다시 보내지 않음 (알림 기록으로 중복 방지, 새 DB 칸 없음)
 * - 막 올라간 요청만 대상 (올라간 지 noticeWindowMinutes 이내). 기능을 처음 켤 때 오래전 요청에 알림이 쏟아지지 않게 하고,
 *   서버가 잠깐 꺼져 있었어도 창 안이면 따라잡음
 * - 건별로 따로 보냄: 한 건이 실패해도 나머지는 가고, 실패한 건은 다음 확인(10분 뒤)에 다시 시도됨 (서버 한 대 기준. 여러 대가 동시에 돌면 같은 알림이 겹칠 수 있음)
 * - 내용은 \"등록한 지 N시간이 넘었는데 아직 기사가 정해지지 않았다\"는 사실만 (기사가 취소해 다시 열린 요청에도 틀리지 않게 \"기다린 시간\"이라고 단정하지 않음)
 */
@Service
@RequiredArgsConstructor
public class WaitingRequestNoticeService {

	private static final Logger log = LoggerFactory.getLogger(WaitingRequestNoticeService.class);

	public static final String TITLE = "기사를 기다리는 요청이 있어요";

	private final ShipmentRepository shipmentRepository;
	private final NotificationService notificationService;
	private final OpenListSettings settings;
	private final Clock clock;

	/** 알림을 보낸 요청 수 */
	public int notifyWaiting() {
		LocalDateTime now = LocalDateTime.now(clock);
		List<Shipment> due = shipmentRepository.findWaitingForNotice(now, settings.boostBefore(now),
				settings.noticeWindowStart(now), TITLE);
		int sent = 0;
		for (Shipment s : due) {
			try {
				notificationService.send(s.getSenderUser().getUserId(), NotificationType.NOTICE, TITLE,
						"「" + titleOf(s) + "」 요청을 올린 지 " + span(settings.boostAfterMinutes())
								+ "이 넘었는데 아직 기사가 정해지지 않았어요. 기사 목록 위쪽에 먼저 보이도록 올려 두었어요. 운임이나 상차 시각을 다시 확인해 보세요.",
						s.getShipmentId());
				sent++;
			} catch (RuntimeException e) {
				log.warn("오래 기다리는 요청 알림을 보내지 못했습니다 (다음 확인 때 다시 시도): shipmentId={}", s.getShipmentId(), e);
			}
		}
		return sent;
	}

	private static String titleOf(Shipment s) {
		return s.getTitle() == null || s.getTitle().isBlank() ? "해당" : s.getTitle();
	}

	/** 1440 → "24시간", 90 → "90분" */
	static String span(long minutes) {
		return minutes % 60 == 0 ? (minutes / 60) + "시간" : minutes + "분";
	}
}
