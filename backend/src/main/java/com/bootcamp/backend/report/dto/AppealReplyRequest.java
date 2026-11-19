package com.bootcamp.backend.report.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * 이의 제기에 대한 관리자 답 { decision, reply }.
 * UPHOLD = 제재 유지, REVOKE = 제재 취소 (취소 사유로도 이 답글이 남음). reply 는 당사자에게 보여 주는 글
 */
public record AppealReplyRequest(
		@NotNull(message = "유지할지 취소할지 골라 주세요.") Decision decision,
		@NotBlank(message = "당사자에게 보여 줄 답글을 적어 주세요.") @Size(max = 1000, message = "답글은 1000자 이하로 적어 주세요.") String reply) {

	public enum Decision {
		UPHOLD, REVOKE
	}
}
