package com.bootcamp.backend.user.dto;

import com.bootcamp.backend.file.ProfileImageUrls;

/** 기사 프로필 사진 (3차 A1). profileImageUrl = /api/files/profile/... , 사진이 없으면 null */
public record ProfileImageResponse(String profileImageUrl) {

	public static ProfileImageResponse ofKey(String key) {
		return new ProfileImageResponse(ProfileImageUrls.of(key));
	}
}
