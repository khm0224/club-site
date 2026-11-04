package com.bootcamp.backend.user.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.user.dto.UserResponse;
import com.bootcamp.backend.user.entity.Company;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.entity.MemberStatus;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.entity.UserType;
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
		if (user.getUserType() == UserType.COMPANY) {
			company = companyMemberRepository.findFirstByUser_UserIdAndStatus(userId, MemberStatus.ACTIVE)
					.map(m -> m.getCompany())
					.orElse(null);
		} else if (user.getUserType() == UserType.DRIVER) {
			driver = driverRepository.findByUser_UserId(userId).orElse(null);
		}
		return UserResponse.of(user, myVerificationService.getMine(userId).verificationStatus(), company, driver);
	}

	@Override
	public void changeDrivable(Long userId, boolean drivable) {
		Driver driver = driverRepository.findByUser_UserId(userId)
				.orElseThrow(() -> BusinessException.notFound("기사 정보를 찾을 수 없습니다."));
		driver.changeDrivable(drivable);
	}
}
