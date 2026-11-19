package com.bootcamp.backend.report.service;

import java.util.List;

import com.bootcamp.backend.report.dto.ReportItem;
import com.bootcamp.backend.report.dto.ReportRequest;

/** 신고 접수 (3차 01 C1 ①). 관리자 목록 · 처리는 다음 단계 */
public interface ReportService {

	/** 신고하기: 그 운송의 화주(요청을 보낸 사람) 또는 배차된 기사만, 상대는 서버가 정함 */
	ReportItem create(Long userId, ReportRequest request);

	/** 내가 낸 신고 (최근 50건) */
	List<ReportItem> mine(Long userId);
}
