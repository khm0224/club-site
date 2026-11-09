package com.bootcamp.backend.verification.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import com.bootcamp.backend.user.entity.AffiliationType;
import com.bootcamp.backend.verification.entity.RequestedType;
import com.bootcamp.backend.verification.rule.WorkType;
import com.bootcamp.backend.verification.verifier.CheckItem;
import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * 내 인증 상태 (GET /api/verifications/me, 로드맵 6-4). 기사 · 회사 화주 · 개인 화주에 따라 채워지는 칸이 다름 (없는 칸은 응답에서 빠짐).
 * verificationStatus: NOT_SUBMITTED | APPROVED | REJECTED | SUSPENDED (DB 값 3개를 화면용으로 바꾼 것)
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record MyVerificationResponse(
		boolean phoneVerified,
		ScreenStatus verificationStatus,
		String rejectionReason,
		LocalDateTime verifiedAt,
		Approved approved,
		List<WorkTypeView> workTypes,
		List<CheckItem> requiredItems,
		Object prefill) {

	public enum ScreenStatus {
		NOT_SUBMITTED, APPROVED, REJECTED, SUSPENDED
	}

	/** 기사가 승인된 뒤 보여줄 내용 */
	public record Approved(WorkType workType, String carrierName, String businessName) {
	}

	/** 화면의 "일하는 방식" 선택지 한 개. 프론트는 이 표를 그대로 사용 */
	public record WorkTypeView(WorkType key, String label, String description, RequestedType requestedType,
			AffiliationType affiliationType, List<CheckItem> requiredItems) {

		public static WorkTypeView of(WorkType w) {
			return new WorkTypeView(w, w.getLabel(), w.getDescription(), w.getRequestedType(), w.getAffiliationType(),
					w.getRequiredItems());
		}
	}

	/** 기사 입력칸 미리 채우기 (마지막 신청서 → 없으면 가입 값) */
	public record DriverPrefill(WorkType workType, String phone, String licenseNumber, LocalDate licenseExpiryDate,
			String freightCertificateNumber, String businessNumber, String carrierBusinessNumber) {
	}

	/** 회사 입력칸 미리 채우기 (companyBusinessNumber 는 읽기 전용) */
	public record CompanyPrefill(String phone, String companyBusinessNumber, String representativeName,
			LocalDate openDate) {
	}
}
