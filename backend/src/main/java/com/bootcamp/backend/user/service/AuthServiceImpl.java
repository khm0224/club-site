package com.bootcamp.backend.user.service;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.security.JwtProvider;
import com.bootcamp.backend.common.util.BusinessNumbers;
import com.bootcamp.backend.user.dto.CompanySignupRequest;
import com.bootcamp.backend.user.dto.DriverSignupRequest;
import com.bootcamp.backend.user.dto.LoginRequest;
import com.bootcamp.backend.user.dto.LoginResponse;
import com.bootcamp.backend.user.dto.PersonalSignupRequest;
import com.bootcamp.backend.user.entity.Company;
import com.bootcamp.backend.user.entity.CompanyMember;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.entity.UserType;
import com.bootcamp.backend.user.repository.CompanyMemberRepository;
import com.bootcamp.backend.user.repository.CompanyRepository;
import com.bootcamp.backend.user.repository.DriverRepository;
import com.bootcamp.backend.user.repository.UserRepository;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Slf4j
@Service
@Transactional
@RequiredArgsConstructor
public class AuthServiceImpl implements AuthService {

	private final UserRepository userRepository;
	private final DriverRepository driverRepository;
	private final CompanyRepository companyRepository;
	private final CompanyMemberRepository companyMemberRepository;
	private final PasswordEncoder passwordEncoder;
	private final JwtProvider jwtProvider;

	/** users INSERT(COMPANY) → companies INSERT → company_members INSERT(OWNER) */
	@Override
	public Long signupCompany(CompanySignupRequest req) {
		checkEmailNotUsed(req.getEmail());
		String businessNumber = BusinessNumbers.normalize(req.getBusinessNumber());
		if (!BusinessNumbers.isValid(businessNumber)) {
			throw BusinessException.badRequest("사업자등록번호가 올바르지 않습니다. 번호를 다시 확인해 주세요.");
		}
		if (companyRepository.existsByBusinessNumber(businessNumber)) {
			throw BusinessException.conflict("이미 등록된 사업자등록번호입니다.");
		}

		User user = userRepository.save(User.builder()
				.email(req.getEmail())
				.passwordHash(passwordEncoder.encode(req.getPassword()))
				.name(req.getName())
				.phone(blankToNull(req.getPhone()))
				.userType(UserType.COMPANY)
				.build());

		Company company = companyRepository.save(Company.builder()
				.companyName(req.getCompanyName())
				.businessNumber(businessNumber)
				.representativeName(blankToNull(req.getRepresentativeName()))
				.phone(blankToNull(req.getCompanyPhone()))
				.address(blankToNull(req.getAddress()))
				.build());

		companyMemberRepository.save(CompanyMember.owner(user, company));
		return user.getUserId();
	}

	/** 개인 화주는 기존 화주 권한을 사용하며 회사 소속 없이 가입한다. */
	@Override
	public Long signupPersonal(PersonalSignupRequest req) {
		checkEmailNotUsed(req.email());
		User user = userRepository.save(User.builder()
				.email(req.email())
				.passwordHash(passwordEncoder.encode(req.password()))
				.name(req.name())
				.phone(blankToNull(req.phone()))
				.userType(UserType.COMPANY)
				.build());
		return user.getUserId();
	}

	/** users INSERT(DRIVER) → drivers INSERT */
	@Override
	public Long signupDriver(DriverSignupRequest req) {
		checkEmailNotUsed(req.getEmail());

		User user = userRepository.save(User.builder()
				.email(req.getEmail())
				.passwordHash(passwordEncoder.encode(req.getPassword()))
				.name(req.getName())
				.phone(blankToNull(req.getPhone()))
				.userType(UserType.DRIVER)
				.build());

		driverRepository.save(Driver.builder()
				.user(user)
				.mainLocation(blankToNull(req.getMainLocation()))
				.licenseNumber(req.getLicenseNumber())
				.licenseExpiryDate(req.getLicenseExpiryDate())
				.preferredStartTime(req.getPreferredStartTime())
				.preferredEndTime(req.getPreferredEndTime())
				.build());
		return user.getUserId();
	}

	@Override
	@Transactional(readOnly = true)
	public LoginResponse login(LoginRequest req) {
		User user = userRepository.findByEmail(req.getEmail())
				.filter(u -> passwordEncoder.matches(req.getPassword(), u.getPasswordHash()))
				.orElseThrow(() -> new BusinessException(org.springframework.http.HttpStatus.UNAUTHORIZED,
						"이메일 또는 비밀번호가 올바르지 않습니다."));

		if (!user.isActive()) {
			throw BusinessException.forbidden("탈퇴한 계정입니다.");
		}

		String token = jwtProvider.createAccessToken(user.getUserId(), user.getEmail(), user.getUserType());
		return new LoginResponse(token, user.getUserId(), user.getEmail(), user.getName(), user.getUserType());
	}

	@Override
	@Transactional(readOnly = true)
	public boolean existsEmail(String email) {
		return userRepository.existsByEmail(email);
	}

	private void checkEmailNotUsed(String email) {
		if (userRepository.existsByEmail(email)) {
			throw BusinessException.conflict("이미 가입된 이메일입니다.");
		}
	}

	private static String blankToNull(String s) {
		return (s == null || s.isBlank()) ? null : s.trim();
	}
}
