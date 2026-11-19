package com.bootcamp.backend.report.service;

import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.report.dto.AdminSanctionItem;
import com.bootcamp.backend.report.dto.AppealReplyRequest.Decision;

/** 관리자 제재 관리 (3차 01 C1 ③ · ⑤): 목록 · 취소 · 이의 제기 답. 제재를 주는 곳은 신고 처리(AdminReportService.sanction) */
public interface AdminSanctionService {

	/**
	 * activeOnly = 지금 효력이 있는 일시 정지 · 영구 정지만, appealPending = 이의 제기가 있고 아직 답하지 않은 것만 (오래된 것부터).
	 * 둘 다 아니면 전체 최근 것부터. page 는 1부터
	 */
	PageResponse<AdminSanctionItem> list(boolean activeOnly, boolean appealPending, int page, int size);

	/** 제재 취소 (사유 필수, 한 번만). 당사자에게 알림 (사유는 안 알림) */
	AdminSanctionItem revoke(Long adminUserId, Long sanctionId, String reason);

	/**
	 * 이의 제기에 답 (한 번): UPHOLD = 제재 유지, REVOKE = 제재 취소(이 답글이 취소 사유로도 남음).
	 * 당사자에게 알림 한 건 ("이의 제기 결과" — 취소 알림이 따로 가지 않음)
	 */
	AdminSanctionItem replyToAppeal(Long adminUserId, Long sanctionId, Decision decision, String reply);
}
