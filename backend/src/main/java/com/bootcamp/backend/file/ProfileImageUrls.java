package com.bootcamp.backend.file;

/**
 * 저장 key(profile/32자.jpg) → 화면이 쓰는 주소(/api/files/profile/32자.jpg).
 * DB 에는 key 만 저장하고, 응답에 넣을 때 이 주소로 바꿈. 사진이 없으면 null (화면은 기본 이미지)
 */
public final class ProfileImageUrls {

	public static final String PREFIX = "/api/files/";

	private ProfileImageUrls() {
	}

	public static String of(String key) {
		return key == null || key.isBlank() ? null : PREFIX + key;
	}
}
