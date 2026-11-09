package com.bootcamp.backend.user.service;

import com.bootcamp.backend.user.dto.CompanySignupRequest;
import com.bootcamp.backend.user.dto.DriverSignupRequest;
import com.bootcamp.backend.user.dto.LoginRequest;
import com.bootcamp.backend.user.dto.LoginResponse;
import com.bootcamp.backend.user.dto.PersonalSignupRequest;

public interface AuthService {

	Long signupCompany(CompanySignupRequest request);

	Long signupPersonal(PersonalSignupRequest request);

	Long signupDriver(DriverSignupRequest request);

	LoginResponse login(LoginRequest request);

	boolean existsEmail(String email);
}
