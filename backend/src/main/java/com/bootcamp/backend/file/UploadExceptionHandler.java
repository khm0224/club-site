package com.bootcamp.backend.file;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;

import com.bootcamp.backend.common.response.ApiResponse;

/**
 * 파일 올리기 오류 → 한국어 400 (3차 A1).
 * GlobalExceptionHandler(A 담당)를 고치지 않으려고 따로 둠. 먼저 검사되도록 가장 높은 순서,
 * 여기 없는 예외는 그대로 GlobalExceptionHandler 로 감.
 */
@RestControllerAdvice
@Order(Ordered.HIGHEST_PRECEDENCE)
public class UploadExceptionHandler {

	static final String NOT_MULTIPART = "사진 파일을 form-data 의 file 칸으로 보내 주세요.";

	/** spring.servlet.multipart.max-file-size(10MB) 를 넘으면 컨트롤러 전에 여기로 옴 */
	@ExceptionHandler(MaxUploadSizeExceededException.class)
	public ResponseEntity<ApiResponse<Void>> tooLarge(MaxUploadSizeExceededException e) {
		return ResponseEntity.badRequest().body(ApiResponse.fail(ProfileImageProcessor.TOO_LARGE));
	}

	@ExceptionHandler(MissingServletRequestPartException.class)
	public ResponseEntity<ApiResponse<Void>> missingPart(MissingServletRequestPartException e) {
		return ResponseEntity.badRequest().body(ApiResponse.fail(ProfileImageProcessor.EMPTY));
	}

	/** form-data 가 아닌 형식(JSON 등)으로 보냈거나 본문이 깨진 경우 */
	@ExceptionHandler(MultipartException.class)
	public ResponseEntity<ApiResponse<Void>> notMultipart(MultipartException e) {
		return ResponseEntity.badRequest().body(ApiResponse.fail(NOT_MULTIPART));
	}
}
