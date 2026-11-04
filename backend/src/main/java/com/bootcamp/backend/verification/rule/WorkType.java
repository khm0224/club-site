package com.bootcamp.backend.verification.rule;

import static com.bootcamp.backend.verification.verifier.CheckItem.BUSINESS;
import static com.bootcamp.backend.verification.verifier.CheckItem.CARRIER;
import static com.bootcamp.backend.verification.verifier.CheckItem.FREIGHT_CERT;
import static com.bootcamp.backend.verification.verifier.CheckItem.IDENTITY;
import static com.bootcamp.backend.verification.verifier.CheckItem.LICENSE;

import java.util.List;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.user.entity.AffiliationType;
import com.bootcamp.backend.verification.entity.RequestedType;
import com.bootcamp.backend.verification.verifier.CheckItem;

/**
 * 화면에 보이는 "일하는 방식" 4개 ↔ ver08 의 requested_type × affiliation_type (로드맵 3-1, 6-4 workTypes).
 * DB 에는 이 값이 없고 requestedType · affiliationType 두 칸으로 저장됩니다.
 */
public enum WorkType {
	DIRECT("직영", "운송사 직원 · 회사 차", RequestedType.COMPANY, AffiliationType.DIRECT,
			List.of(IDENTITY, LICENSE, FREIGHT_CERT, CARRIER)),
	JIIP("지입", "내 차 · 운송사 명의 · 개인사업자", RequestedType.HYBRID, AffiliationType.JIIP,
			List.of(IDENTITY, LICENSE, FREIGHT_CERT, BUSINESS, CARRIER)),
	INDIVIDUAL("개인", "내 차 · 내 명의 노란 번호판", RequestedType.INDIVIDUAL, null,
			List.of(IDENTITY, LICENSE, FREIGHT_CERT, BUSINESS)),
	MIXED("혼합", "운송사 직영 + 내 개인 운송사업", RequestedType.HYBRID, AffiliationType.DIRECT,
			List.of(IDENTITY, LICENSE, FREIGHT_CERT, BUSINESS, CARRIER));

	private final String label;
	private final String description;
	private final RequestedType requestedType;
	private final AffiliationType affiliationType;
	private final List<CheckItem> requiredItems;

	WorkType(String label, String description, RequestedType requestedType, AffiliationType affiliationType,
			List<CheckItem> requiredItems) {
		this.label = label;
		this.description = description;
		this.requestedType = requestedType;
		this.affiliationType = affiliationType;
		this.requiredItems = requiredItems;
	}

	/**
	 * 신청 값 조합 검사 (5단계 3번). DB CHECK 와 같은 규칙이라, 어기면 저장 때 500 이 나므로 여기서 먼저 400.
	 */
	public static WorkType resolve(RequestedType requestedType, AffiliationType affiliationType) {
		if (requestedType == null) {
			throw BusinessException.badRequest("일하는 방식을 선택해 주세요.");
		}
		if (requestedType == RequestedType.INDIVIDUAL && affiliationType != null) {
			throw BusinessException.badRequest("개인 방식은 소속 관계를 선택하지 않습니다.");
		}
		if (requestedType != RequestedType.INDIVIDUAL && affiliationType == null) {
			throw BusinessException.badRequest("소속 관계(직영 / 지입)를 선택해 주세요.");
		}
		if (requestedType == RequestedType.COMPANY && affiliationType == AffiliationType.JIIP) {
			throw BusinessException.badRequest("지입 기사는 본인 사업자번호가 필요합니다.");
		}
		for (WorkType w : values()) {
			if (w.requestedType == requestedType && w.affiliationType == affiliationType) {
				return w;
			}
		}
		throw new IllegalStateException("처리하지 못한 조합: " + requestedType + " + " + affiliationType);
	}

	public boolean needsBusiness() {
		return requiredItems.contains(BUSINESS);
	}

	public boolean needsCarrier() {
		return requiredItems.contains(CARRIER);
	}

	public String getLabel() {
		return label;
	}

	public String getDescription() {
		return description;
	}

	public RequestedType getRequestedType() {
		return requestedType;
	}

	public AffiliationType getAffiliationType() {
		return affiliationType;
	}

	public List<CheckItem> getRequiredItems() {
		return requiredItems;
	}
}
