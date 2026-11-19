package com.bootcamp.backend.report.service;

import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.report.dto.AdminReportDetail;
import com.bootcamp.backend.report.dto.AdminReportListItem;
import com.bootcamp.backend.report.dto.AdminSanctionItem;
import com.bootcamp.backend.report.dto.DirectSanctionRequest;
import com.bootcamp.backend.report.dto.ReportSanctionRequest;

/** 관리자 신고 처리 (3차 01 C1 ②): 목록 · 상세 · 검토 시작 · 기각 · 경고. 일시 정지 · 영구 정지는 다음 단계 */
public interface AdminReportService {

	/** status = 쉼표로 여러 개 (예: RECEIVED,IN_REVIEW), 비우면 전체. 오래된 것부터. page 는 1부터 */
	PageResponse<AdminReportListItem> list(String status, int page, int size);

	AdminReportDetail detail(Long reportId);

	/** 접수 → 검토 중 */
	AdminReportDetail startReview(Long adminUserId, Long reportId);

	/** 기각 (사유 필수). 신고한 사람에게만 알림 */
	AdminReportDetail dismiss(Long adminUserId, Long reportId, String memo);

	/** 신고를 근거로 제재 (② 는 경고만). 제재 기록 + 처리함 + 알림 */
	AdminReportDetail sanction(Long adminUserId, Long reportId, ReportSanctionRequest request);

	/** 신고 없이 회원에게 바로 제재 (이메일로 찾음, report_id NULL). 규칙 · 알림은 신고 제재와 같고 신고한 사람이 없으니 그쪽 알림만 없음 */
	AdminSanctionItem sanctionUser(Long adminUserId, DirectSanctionRequest request);
}
