package com.bootcamp.backend.file;

import java.time.Duration;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import lombok.RequiredArgsConstructor;

/**
 * 저장한 파일 내려 주기 (3차 A1, 03 OA8). 로그인한 사람만 (SecurityConfig anyRequest().authenticated()).
 * - 주소의 파일 이름은 서버가 만든 무작위 32자 → 짐작해서 남의 사진을 열 수 없음. 없거나 잘못된 이름은 404
 *   (본문 없이 404: &lt;img&gt; 는 Accept 가 image/* 라 JSON 오류 본문을 줄 수 없음. 화면은 기본 이미지로 대신)
 * - 종류는 서버가 정함 (image/jpeg · image/png) + nosniff → 브라우저가 다른 형식으로 해석하지 않음
 * - 같은 이름의 파일은 내용이 바뀌지 않으므로(바꾸면 새 이름) 브라우저에 7일 보관. private = 공용 캐시에는 안 남김
 * - &lt;img src="/api/files/..."&gt; 로 쓰면 로그인 쿠키(경로 /api)가 같이 가서 바로 보임
 */
@RestController
@RequestMapping("/api/files")
@RequiredArgsConstructor
public class FileController {

	private final FileStorage fileStorage;

	@GetMapping("/profile/{name}")
	public ResponseEntity<byte[]> profile(@PathVariable(name = "name") String name) {
		byte[] bytes = fileStorage.read("profile/" + name).orElse(null);
		if (bytes == null) {
			return ResponseEntity.notFound().build();
		}
		MediaType type = name.endsWith(".png") ? MediaType.IMAGE_PNG : MediaType.IMAGE_JPEG;
		return ResponseEntity.ok()
				.contentType(type)
				.cacheControl(CacheControl.maxAge(Duration.ofDays(7)).cachePrivate())
				.header("X-Content-Type-Options", "nosniff")
				.body(bytes);
	}
}
