package com.bootcamp.backend.user.service;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.security.JwtProvider;
import com.bootcamp.backend.user.dto.LoginResponse;
import com.bootcamp.backend.user.dto.LoginResult;
import com.bootcamp.backend.user.dto.MyInfoUpdateRequest;
import com.bootcamp.backend.user.dto.PasswordChangeRequest;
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
	private final PasswordEncoder passwordEncoder;
	private final JwtProvider jwtProvider;
	private final PasswordCheck passwordCheck;
	private final OpenWorkService openWorkService;

	static final String CONTACT_LOCKED = "진행 중인 운송이 있어 연락처를 바꿀 수 없습니다. 운송이 끝나고 화주가 완료를 확인한 뒤 바꿔 주세요.";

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

	/**
	 * 내 정보 수정 (4-3): 이름 · 이메일(로그인 아이디) · 연락처.
	 * 이메일은 다른 회원과 겹치면 409. 번호나 이름이 바뀌면 본인인증 초기화 (User#changeProfile).
	 * 인증이 끝난 기사는 이름을 못 바꿈: 면허 · 화물운송 자격을 그 이름으로 확인했으므로 (바꾸려면 고객센터)
	 * 이메일(로그인 아이디) · 이름 · 연락처 중 하나라도 바꾸면 현재 비밀번호 확인 (보안 14-9, REPORT 9):
	 * 로그인된 화면만으로 연락처 · 이름을 바꾼 뒤 비밀번호 찾기로 계정을 가져가지 못하게. 바뀐 게 없으면 비밀번호 없이 저장
	 * 진행 중인 운송이 있는 기사는 연락처를 못 바꿈 (409): 화주 화면의 전화 버튼이 이 번호를 그대로 보여 주는데, 바꾸면 인증이 풀린 번호가 됨
	 */
	@Override
	public UserResponse updateMe(Long userId, MyInfoUpdateRequest req) {
		User user = userRepository.findById(userId)
				.orElseThrow(() -> BusinessException.notFound("회원 정보를 찾을 수 없습니다."));

		String email = req.getEmail().trim();
		boolean emailChanged = !email.equalsIgnoreCase(user.getEmail());
		if (emailChanged) {
			if (User.isReservedEmail(email)) {
				throw BusinessException.badRequest("사용할 수 없는 이메일입니다.");
			}
			if (userRepository.existsByEmailIgnoreCase(email)) {
				throw BusinessException.conflict("이미 사용 중인 이메일입니다.");
			}
		}

		String name = req.getName() == null ? user.getName() : req.getName().trim();
		boolean nameChanged = !name.equals(user.getName());
		if (nameChanged && driverRepository.findByUser_UserId(userId).filter(Driver::isApproved).isPresent()) {
			throw BusinessException.badRequest("기사 인증이 끝난 뒤에는 이름을 바꿀 수 없습니다. 고객센터로 문의해 주세요.");
		}

		String phone = blankToNull(req.getPhone());
		boolean phoneChanged = !java.util.Objects.equals(phone, user.getPhone());
		if (phoneChanged && user.isDriver()) {
			// 선정 · 배차와 겹치지 않게 기사 행을 먼저 잠금 (그쪽도 기사 행을 잠근 뒤 본인인증을 확인함)
			driverRepository.findByUserIdForUpdate(userId);
			if (openWorkService.driverHasOpenWork(userId)) {
				throw BusinessException.conflict(CONTACT_LOCKED);
			}
		}
		if (emailChanged || nameChanged || phoneChanged) {
			if (req.getCurrentPassword() == null || req.getCurrentPassword().isEmpty()) {
				throw BusinessException.badRequest(emailChanged ? "이메일을 바꾸려면 현재 비밀번호를 입력해 주세요."
						: "이름이나 연락처를 바꾸려면 현재 비밀번호를 입력해 주세요.");
			}
			passwordCheck.confirm(user, req.getCurrentPassword(), "현재 비밀번호가 올바르지 않습니다.");
		}

		user.changeProfile(name, email, phone);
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

	/** 현재 비밀번호가 틀리면 400 (401 이면 화면이 로그인 화면으로 튕김) */
	@Override
	public LoginResult changePassword(Long userId, PasswordChangeRequest req) {
		User user = userRepository.findById(userId)
				.orElseThrow(() -> BusinessException.notFound("회원 정보를 찾을 수 없습니다."));
		passwordCheck.confirm(user, req.currentPassword(), "현재 비밀번호가 올바르지 않습니다.");
		if (passwordEncoder.matches(req.newPassword(), user.getPasswordHash())) {
			throw BusinessException.badRequest("새 비밀번호는 현재 비밀번호와 달라야 합니다.");
		}
		user.changePassword(passwordEncoder.encode(req.newPassword()));

		// 버전이 오른 뒤의 값으로 새 토큰 → 다른 기기는 401, 지금 화면은 로그인 유지
		String token = jwtProvider.createAccessToken(user.getUserId(), user.getEmail(), user.getUserType(),
				user.getTokenVersion());
		return new LoginResult(token,
				new LoginResponse(user.getUserId(), user.getEmail(), user.getName(), user.getUserType()));
	}
}
