package com.bootcamp.backend.user.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.user.dto.MyInfoUpdateRequest;
import com.bootcamp.backend.user.dto.UserResponse;
import com.bootcamp.backend.user.entity.Company;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.entity.MemberStatus;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.repository.CompanyMemberRepository;
import com.bootcamp.backend.user.repository.DriverRepository;
import com.bootcamp.backend.user.repository.UserRepository;
import com.bootcamp.backend.verification.service.MyVerificationService;

import lombok.RequiredArgsConstructor;

@Service
@Transactional
@RequiredArgsConstructor
public class UserServiceImpl implements UserService {

	private final UserRepository userRepository;
	private final DriverRepository driverRepository;
	private final CompanyMemberRepository companyMemberRepository;
	private final MyVerificationService myVerificationService;

	@Override
	@Transactional(readOnly = true)
	public UserResponse getMe(Long userId) {
		User user = userRepository.findById(userId)
				.orElseThrow(() -> BusinessException.notFound("회원 정보를 찾을 수 없습니다."));

		Company company = null;
		Driver driver = null;
		// 역할 플래그 기준 (여러 개 가능). 기사면 기사 정보, 화주면 소속 회사 (개인 화주는 없음)
		if (user.isDriver()) {
			driver = driverRepository.findByUser_UserId(userId).orElse(null);
		}
		if (user.isRequester()) {
			company = companyMemberRepository.findFirstByUser_UserIdAndStatus(userId, MemberStatus.ACTIVE)
					.map(m -> m.getCompany())
					.orElse(null);
		}
		return UserResponse.of(user, myVerificationService.getMine(userId).verificationStatus(), company, driver);
	}

	/** 내 정보 수정: 이메일(로그인 아이디) · 연락처. 이메일은 다른 회원과 겹치면 409, 번호가 바뀌면 본인인증 초기화 (4-3) */
	@Override
	public UserResponse updateMe(Long userId, MyInfoUpdateRequest req) {
		User user = userRepository.findById(userId)
				.orElseThrow(() -> BusinessException.notFound("회원 정보를 찾을 수 없습니다."));

		String email = req.getEmail().trim();
		if (!email.equalsIgnoreCase(user.getEmail()) && userRepository.existsByEmailIgnoreCase(email)) {
			throw BusinessException.conflict("이미 사용 중인 이메일입니다.");
		}
		user.changeContact(email, blankToNull(req.getPhone()));
		return getMe(userId);
	}

	private static String blankToNull(String s) {
		return (s == null || s.isBlank()) ? null : s.trim();
	}

	@Override
	public void changeDrivable(Long userId, boolean drivable) {
		Driver driver = driverRepository.findByUser_UserId(userId)
				.orElseThrow(() -> BusinessException.notFound("기사 정보를 찾을 수 없습니다."));
		driver.changeDrivable(drivable);
	}

	@Override
	public void logout(Long userId) {
		User user = userRepository.findById(userId)
				.orElseThrow(() -> BusinessException.notFound("회원 정보를 찾을 수 없습니다."));
		user.invalidateTokens();
	}
}
