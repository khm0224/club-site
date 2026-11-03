package com.bootcamp.backend.user.service;

import com.bootcamp.backend.user.dto.UserResponse;

public interface UserService {

	UserResponse getMe(Long userId);

	void changeDrivable(Long userId, boolean drivable);
}
