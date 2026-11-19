package com.bootcamp.backend.file;

import java.io.IOException;
import java.util.Map;
import java.util.concurrent.TimeUnit;

import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.LoginUser;

import lombok.RequiredArgsConstructor;

/**
 * 기사 프로필 사진 (3차 A1, 02_보안 SD1).
 * 올리기 · 지우기는 기사 본인만 (SecurityConfig: /api/drivers/** = DRIVER). 내려 받기는 로그인한 누구나 —
 * 단 주소의 값이 추측할 수 없는 무작위 값이라, 사진 주소를 응답으로 받은 사람(지원자 목록 · 요청 상세 · 본인)만 알 수 있음.
 * 쿠키가 /api 에만 실려서 모두 /api 아래. 값을 바꾸는 요청은 기존 위조 요청 방어(X-XSRF-TOKEN)가 그대로 적용됨.
 */
@RestController
@RequiredArgsConstructor
public class ProfileImageController {

	private final ProfileImageService profileImageService;

	/** multipart 로 file 한 칸. 줄여서 다시 만든 한 장만 저장. 응답 { profileImageUrl } */
	@PostMapping("/api/drivers/me/profile-image")
	public ApiResponse<Map<String, String>> upload(@AuthenticationPrincipal LoginUser loginUser,
			@RequestPart(name = "file") MultipartFile file) {
		byte[] bytes;
		try {
			bytes = file.getBytes();
		} catch (IOException e) {
			throw BusinessException.badRequest("파일을 읽지 못했습니다. 다시 올려 주세요.");
		}
		String url = profileImageService.upload(loginUser.userId(), bytes);
		return ApiResponse.ok(Map.of("profileImageUrl", url), "사진을 올렸습니다.");
	}

	@DeleteMapping("/api/drivers/me/profile-image")
	public ApiResponse<Void> remove(@AuthenticationPrincipal LoginUser loginUser) {
		profileImageService.remove(loginUser.userId());
		return ApiResponse.ok(null, "사진을 지웠습니다.");
	}

	/**
	 * 사진 내려 주기. 형식은 서버가 저장한 값(image/jpeg)으로 고정하고 브라우저가 추측하지 못하게 nosniff,
	 * 캐시는 본인 브라우저에만(private). 주소의 값은 사진을 새로 올리면 바뀌므로 오래 캐시해도 옛 사진이 남지 않음
	 */
	@GetMapping("/api/files/profile/{imageId}")
	public ResponseEntity<byte[]> download(@PathVariable(name = "imageId") String imageId) {
		ProfileImageService.StoredImage image = profileImageService.find(imageId)
				.orElseThrow(() -> BusinessException.notFound("사진을 찾을 수 없습니다."));
		return ResponseEntity.ok()
				.contentType(MediaType.parseMediaType(image.contentType()))
				.header("X-Content-Type-Options", "nosniff")
				.header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline().filename("profile.jpg").build().toString())
				.cacheControl(CacheControl.maxAge(1, TimeUnit.HOURS).cachePrivate())
				.body(image.bytes());
	}
}
