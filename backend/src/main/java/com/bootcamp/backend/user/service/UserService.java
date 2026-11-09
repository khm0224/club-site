package com.bootcamp.backend.user.service;

import com.bootcamp.backend.user.dto.MyInfoUpdateRequest;

import com.bootcamp.backend.user.dto.UserResponse;

public interface UserService {

	UserResponse getMe(Long userId);

	UserResponse updateMe(Long userId, MyInfoUpdateRequest request);

	void changeDrivable(Long userId, boolean drivable);
}
