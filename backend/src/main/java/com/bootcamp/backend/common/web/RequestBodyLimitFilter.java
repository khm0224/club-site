package com.bootcamp.backend.common.web;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.regex.Pattern;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import com.bootcamp.backend.common.response.ApiResponse;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;

/**
 * 요청 본문 크기 상한 (REPORT 25). 회사 차량 등록 · 수정(사진을 base64 로 담는 JSON, 최대 7MB)만 8MB, 나머지 요청은 1MB.
 * 파일 업로드(multipart)는 spring.servlet.multipart.* 설정이 따로 막으므로 여기서는 건드리지 않음.
 * - Content-Length 가 상한을 넘으면 읽지 않고 바로 413
 * - 길이를 안 밝힌 요청(chunked)은 읽는 동안 세다가 넘으면 BodyTooLargeException → GlobalExceptionHandler 가 413
 * 로그인 확인(JwtAuthFilter, DB 조회)보다 먼저 돌도록 가장 앞쪽 순서
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class RequestBodyLimitFilter extends OncePerRequestFilter {

	public static final long DEFAULT_LIMIT = 1024L * 1024;
	public static final long PHOTO_LIMIT = 8L * 1024 * 1024;
	public static final String TOO_LARGE = "요청 내용이 너무 큽니다.";

	private static final String VEHICLES = "/api/companies/me/vehicles";
	private static final Pattern VEHICLE_ITEM = Pattern.compile("^/api/companies/me/vehicles/\\d+$");

	/** 본문 상한을 넘었을 때 (길이를 안 밝힌 요청을 읽는 중) */
	public static class BodyTooLargeException extends IOException {
		private static final long serialVersionUID = 1L;

		public BodyTooLargeException() {
			super(TOO_LARGE);
		}
	}

	static long limitFor(String method, String path) {
		boolean photo = ("POST".equals(method) && VEHICLES.equals(path))
				|| ("PUT".equals(method) && path != null && VEHICLE_ITEM.matcher(path).matches());
		return photo ? PHOTO_LIMIT : DEFAULT_LIMIT;
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		String type = request.getContentType();
		if (type != null && type.toLowerCase(Locale.ROOT).startsWith("multipart/")) {
			chain.doFilter(request, response);
			return;
		}
		long limit = limitFor(request.getMethod(), request.getRequestURI());
		long length = request.getContentLengthLong();
		if (length > limit) {
			response.setStatus(413);
			response.setContentType(MediaType.APPLICATION_JSON_VALUE);
			response.setCharacterEncoding("UTF-8");
			response.getWriter().write(ApiResponse.failJson(TOO_LARGE));
			return;
		}
		chain.doFilter(length >= 0 ? request : new LimitedRequest(request, limit), response);
	}

	/** 길이를 안 밝힌 요청: 읽은 바이트를 세다가 상한을 넘으면 예외 */
	private static final class LimitedRequest extends HttpServletRequestWrapper {
		private final long limit;
		private ServletInputStream stream;

		LimitedRequest(HttpServletRequest request, long limit) {
			super(request);
			this.limit = limit;
		}

		@Override
		public ServletInputStream getInputStream() throws IOException {
			if (stream == null) {
				stream = new LimitedStream(super.getInputStream(), limit);
			}
			return stream;
		}

		@Override
		public BufferedReader getReader() throws IOException {
			String encoding = getCharacterEncoding();
			Charset charset = encoding == null ? StandardCharsets.UTF_8 : Charset.forName(encoding);
			return new BufferedReader(new InputStreamReader(getInputStream(), charset));
		}
	}

	private static final class LimitedStream extends ServletInputStream {
		private final ServletInputStream in;
		private final long limit;
		private long count;

		LimitedStream(ServletInputStream in, long limit) {
			this.in = in;
			this.limit = limit;
		}

		private int counted(int n) throws IOException {
			if (n > 0) {
				count += n;
				if (count > limit) {
					throw new BodyTooLargeException();
				}
			}
			return n;
		}

		@Override
		public int read() throws IOException {
			int b = in.read();
			if (b >= 0) {
				counted(1);
			}
			return b;
		}

		@Override
		public int read(byte[] b, int off, int len) throws IOException {
			return counted(in.read(b, off, len));
		}

		@Override
		public boolean isFinished() {
			return in.isFinished();
		}

		@Override
		public boolean isReady() {
			return in.isReady();
		}

		@Override
		public void setReadListener(ReadListener listener) {
			in.setReadListener(listener);
		}
	}
}
