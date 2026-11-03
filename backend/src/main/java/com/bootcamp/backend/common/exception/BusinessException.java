package com.bootcamp.backend.common.exception;

import org.springframework.http.HttpStatus;

import lombok.Getter;

/** 서비스에서 "정상적인 실패"를 알릴 때 사용 (HTTP 상태 + 사용자에게 보여줄 메시지) */
@Getter
public class BusinessException extends RuntimeException {

	private final HttpStatus status;

	public BusinessException(HttpStatus status, String message) {
		super(message);
		this.status = status;
	}

	public static BusinessException badRequest(String message) {
		return new BusinessException(HttpStatus.BAD_REQUEST, message);
	}

	public static BusinessException forbidden(String message) {
		return new BusinessException(HttpStatus.FORBIDDEN, message);
	}

	public static BusinessException notFound(String message) {
		return new BusinessException(HttpStatus.NOT_FOUND, message);
	}

	public static BusinessException conflict(String message) {
		return new BusinessException(HttpStatus.CONFLICT, message);
	}
}
