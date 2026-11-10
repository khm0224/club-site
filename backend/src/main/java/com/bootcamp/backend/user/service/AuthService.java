package com.bootcamp.backend.user.service;

import com.bootcamp.backend.user.dto.CompanySignupRequest;
import com.bootcamp.backend.user.dto.DriverSignupRequest;
import com.bootcamp.backend.user.dto.LoginRequest;
import com.bootcamp.backend.user.dto.LoginResult;
import com.bootcamp.backend.user.dto.PersonalSignupRequest;

public interface AuthService {

	Long signupCompany(CompanySignupRequest request);

	Long signupPersonal(PersonalSignupRequest request);

	Long signupDriver(DriverSignupRequest request);

	/** 토큰 + 응답 본문. 토큰은 컨트롤러가 쿠키로 내려 줌 (C3) */
	LoginResult login(LoginRequest request);

	boolean existsEmail(String email);
}
