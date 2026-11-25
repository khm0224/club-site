package com.bootcamp.backend.common.exception;

import java.sql.SQLException;
import java.util.NoSuchElementException;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import com.bootcamp.backend.common.response.ApiResponse;

import lombok.extern.slf4j.Slf4j;

/** 예외는 여기 한 곳에서 공통 응답 형식으로 바꿉니다. 컨트롤러에서 try-catch 하지 않습니다. */
@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

	@ExceptionHandler(BusinessException.class)
	public ResponseEntity<ApiResponse<Void>> handleBusiness(BusinessException e) {
		return ResponseEntity.status(e.getStatus()).body(ApiResponse.fail(e.getMessage()));
	}

	@ExceptionHandler(MethodArgumentNotValidException.class)
	public ResponseEntity<ApiResponse<Void>> handleValidation(MethodArgumentNotValidException e) {
		String message = e.getBindingResult().getFieldErrors().stream()
				.findFirst()
				.map(err -> err.getDefaultMessage())
				.orElse("입력값을 확인해 주세요.");
		return ResponseEntity.badRequest().body(ApiResponse.fail(message));
	}

	@ExceptionHandler(HttpMessageNotReadableException.class)
	public ResponseEntity<ApiResponse<Void>> handleNotReadable(HttpMessageNotReadableException e) {
		// 길이를 안 밝힌 요청이 본문 상한을 넘은 경우 (RequestBodyLimitFilter, REPORT 25)
		for (Throwable t = e; t != null; t = t.getCause()) {
			if (t instanceof com.bootcamp.backend.common.web.RequestBodyLimitFilter.BodyTooLargeException) {
				return ResponseEntity.status(413)
						.body(ApiResponse.fail(com.bootcamp.backend.common.web.RequestBodyLimitFilter.TOO_LARGE));
			}
		}
		return ResponseEntity.badRequest().body(ApiResponse.fail("요청 형식이 올바르지 않습니다."));
	}

	/** 길이를 안 밝힌 요청이 본문 상한을 넘은 경우 (읽기 도중 그대로 올라온 경우) */
	@ExceptionHandler(com.bootcamp.backend.common.web.RequestBodyLimitFilter.BodyTooLargeException.class)
	public ResponseEntity<ApiResponse<Void>> handleTooLarge(
			com.bootcamp.backend.common.web.RequestBodyLimitFilter.BodyTooLargeException e) {
		return ResponseEntity.status(413).body(ApiResponse.fail(com.bootcamp.backend.common.web.RequestBodyLimitFilter.TOO_LARGE));
	}

	/** GET / POST 를 잘못 고른 경우 (예: 로그인을 GET 으로) */
	@ExceptionHandler(HttpRequestMethodNotSupportedException.class)
	public ResponseEntity<ApiResponse<Void>> handleMethod(HttpRequestMethodNotSupportedException e) {
		return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED)
				.body(ApiResponse.fail("요청 방식이 올바르지 않습니다. (" + e.getMethod() + " 는 지원하지 않음, 가능: "
						+ String.join(", ", e.getSupportedMethods() == null ? new String[0] : e.getSupportedMethods()) + ")"));
	}

	/** form-data 등 JSON 이 아닌 형식으로 보낸 경우 (Postman Body → raw → JSON) */
	@ExceptionHandler(HttpMediaTypeNotSupportedException.class)
	public ResponseEntity<ApiResponse<Void>> handleMediaType(HttpMediaTypeNotSupportedException e) {
		return ResponseEntity.status(HttpStatus.UNSUPPORTED_MEDIA_TYPE)
				.body(ApiResponse.fail("JSON 형식(Content-Type: application/json)으로 보내 주세요."));
	}

	/** 꼭 필요한 주소 값(?email= 등)이 빠진 경우 — 처리하지 않으면 일반 오류(500)로 떨어짐 */
	@ExceptionHandler(MissingServletRequestParameterException.class)
	public ResponseEntity<ApiResponse<Void>> handleMissingParam(MissingServletRequestParameterException e) {
		return ResponseEntity.badRequest().body(ApiResponse.fail("'" + e.getParameterName() + "' 값이 필요합니다."));
	}

	@ExceptionHandler(MethodArgumentTypeMismatchException.class)
	public ResponseEntity<ApiResponse<Void>> handleTypeMismatch(MethodArgumentTypeMismatchException e) {
		return ResponseEntity.badRequest().body(ApiResponse.fail("'" + e.getName() + "' 값이 올바르지 않습니다."));
	}

	@ExceptionHandler(NoResourceFoundException.class)
	public ResponseEntity<ApiResponse<Void>> handleNoResource(NoResourceFoundException e) {
		return ResponseEntity.status(HttpStatus.NOT_FOUND).body(ApiResponse.fail("요청한 주소를 찾을 수 없습니다."));
	}

	@ExceptionHandler(NoSuchElementException.class)
	public ResponseEntity<ApiResponse<Void>> handleNotFound(NoSuchElementException e) {
		return ResponseEntity.status(HttpStatus.NOT_FOUND).body(ApiResponse.fail("데이터를 찾을 수 없습니다."));
	}

	@ExceptionHandler(AccessDeniedException.class)
	public ResponseEntity<ApiResponse<Void>> handleAccessDenied(AccessDeniedException e) {
		return ResponseEntity.status(HttpStatus.FORBIDDEN).body(ApiResponse.fail("권한이 없습니다."));
	}

	@ExceptionHandler(PessimisticLockingFailureException.class)
	public ResponseEntity<ApiResponse<Void>> handleLock(PessimisticLockingFailureException e) {
		return ResponseEntity.status(HttpStatus.CONFLICT).body(ApiResponse.fail("다른 기사가 처리 중입니다. 잠시 후 다시 시도해 주세요."));
	}

	/**
	 * DB 제약 위반 (2차_내용 P0-7). DB CHECK 는 마지막 방어선이라, 정상 흐름에서 여기 오면 서버 검사가 빠진 버그.
	 * - UNIQUE 위반(23505) → 409 (두 번 누르기 · 동시 처리)
	 * - CHECK(23514) · NOT NULL(23502) · 외래키(23503) 위반 → 400
	 * 서버 로그에 제약 이름(chk_... · ux_...)을 남김 → 어느 서버 검사가 빠졌는지 바로 찾기 (QA 기록 대상, 8번)
	 */
	@ExceptionHandler(DataIntegrityViolationException.class)
	public ResponseEntity<ApiResponse<Void>> handleDataIntegrity(DataIntegrityViolationException e) {
		String sqlState = findSqlState(e);
		String constraint = findConstraintName(e);
		if ("23505".equals(sqlState)) {
			log.warn("DB UNIQUE 위반 [{}] - 동시 처리이거나 서버 중복 검사가 빠짐", constraint);
			return ResponseEntity.status(HttpStatus.CONFLICT).body(ApiResponse.fail("이미 처리된 요청입니다."));
		}
		log.error("DB 제약 위반 [{}] (SQLState {}) - 서버 검사가 빠졌습니다. 2차_내용 9번 QA 기록 대상", constraint, sqlState, e);
		return ResponseEntity.badRequest().body(ApiResponse.fail("입력값이 정해진 규칙에 맞지 않습니다."));
	}

	/** 예외 원인을 따라가며 SQLState (PostgreSQL 23xxx) */
	private static String findSqlState(Throwable e) {
		for (Throwable t = e; t != null; t = t.getCause()) {
			if (t instanceof SQLException sql && sql.getSQLState() != null) {
				return sql.getSQLState();
			}
		}
		return null;
	}

	/**
	 * 위반한 제약 이름 (chk_shipment_required_tonnage 등). 모르면 "?".
	 * PostgreSQL 드라이버 오류의 constraint 칸을 먼저 봄 (DB 메시지 언어와 상관없음. PSQLException 은 runtimeOnly 라 리플렉션),
	 * 없으면 Hibernate 가 영어 메시지에서 뽑은 이름.
	 */
	private static String findConstraintName(Throwable e) {
		for (Throwable t = e; t != null; t = t.getCause()) {
			if (t instanceof SQLException) {
				try {
					Object serverMessage = t.getClass().getMethod("getServerErrorMessage").invoke(t);
					Object name = serverMessage == null ? null
							: serverMessage.getClass().getMethod("getConstraint").invoke(serverMessage);
					if (name != null) {
						return name.toString();
					}
				} catch (ReflectiveOperationException ignored) {
					// PostgreSQL 이 아닌 드라이버
				}
			}
			if (t instanceof org.hibernate.exception.ConstraintViolationException cve
					&& cve.getConstraintName() != null) {
				return cve.getConstraintName();
			}
		}
		return "?";
	}

	@ExceptionHandler(Exception.class)
	public ResponseEntity<ApiResponse<Void>> handleEtc(Exception e) {
		log.error("처리하지 못한 예외", e);
		return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(ApiResponse.fail("서버 오류가 발생했습니다."));
	}
}
