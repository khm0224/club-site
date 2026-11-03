package com.bootcamp.backend.user.service;

import com.bootcamp.backend.user.dto.CompanySignupRequest;
import com.bootcamp.backend.user.dto.DriverSignupRequest;
import com.bootcamp.backend.user.dto.LoginRequest;
import com.bootcamp.backend.user.dto.LoginResponse;

public interface AuthService {

	Long signupCompany(CompanySignupRequest request);

	Long signupDriver(DriverSignupRequest request);

	LoginResponse login(LoginRequest request);

	boolean existsEmail(String email);
}
