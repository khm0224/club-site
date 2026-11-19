package com.bootcamp.backend.report.service;

import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.report.dto.AdminSanctionItem;

/** 관리자 제재 관리 (3차 01 C1 ③): 목록 · 취소. 제재를 주는 곳은 신고 처리(AdminReportService.sanction) */
public interface AdminSanctionService {

	/** activeOnly = 지금 효력이 있는 일시 정지 · 영구 정지만. 최근 것부터. page 는 1부터 */
	PageResponse<AdminSanctionItem> list(boolean activeOnly, int page, int size);

	/** 제재 취소 (사유 필수, 한 번만). 당사자에게 알림 (사유는 안 알림) */
	AdminSanctionItem revoke(Long adminUserId, Long sanctionId, String reason);
}
