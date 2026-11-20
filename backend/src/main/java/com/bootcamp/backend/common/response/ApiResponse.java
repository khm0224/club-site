package com.bootcamp.backend.common.response;

import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Getter;

/**
 * 모든 API 공통 응답 형식 (TEAM_GUIDE 7-2)
 * 성공: { "success": true,  "data": {...}, "message": null }
 * 실패: { "success": false, "data": null,  "message": "에러 메시지" }
 */
@Getter
@AllArgsConstructor(access = AccessLevel.PRIVATE)
public class ApiResponse<T> {

	private final boolean success;
	private final T data;
	private final String message;

	public static <T> ApiResponse<T> ok(T data) {
		return new ApiResponse<>(true, data, null);
	}

	public static <T> ApiResponse<T> ok(T data, String message) {
		return new ApiResponse<>(true, data, message);
	}

	public static ApiResponse<Void> fail(String message) {
		return new ApiResponse<>(false, null, message);
	}

	/** Security 필터처럼 Jackson을 쓰기 어려운 곳에서 실패 응답 JSON 문자열을 만들 때 사용 */
	public static String failJson(String message) {
		String escaped = message == null ? "" : message.replace("\\", "\\\\").replace("\"", "\\\"");
		return "{\"success\":false,\"data\":null,\"message\":\"" + escaped + "\"}";
	}

    /** Fixed authentication reason code; never includes tokens or account identifiers. */
    public static String authFailJson(String message, String reason) {
        String json = failJson(message);
        return json.substring(0, json.length() - 1) + ",\"authReason\":\""
            + reason.replace("\\", "\\\\").replace("\"", "\\\"") + "\"}";
    }
}
