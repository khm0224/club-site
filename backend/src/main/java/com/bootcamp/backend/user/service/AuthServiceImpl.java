package com.bootcamp.backend.user.service;

import java.time.LocalDateTime;

import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.policy.PolicyVersions;
import com.bootcamp.backend.common.security.JwtProvider;
import com.bootcamp.backend.common.util.BusinessNumbers;
import com.bootcamp.backend.request.service.RegistrationTransactions;
import com.bootcamp.backend.user.dto.CompanySignupRequest;
import com.bootcamp.backend.user.dto.DriverSignupRequest;
import com.bootcamp.backend.user.dto.LoginRequest;
import com.bootcamp.backend.user.dto.LoginResponse;
import com.bootcamp.backend.user.dto.LoginResult;
import com.bootcamp.backend.user.dto.PersonalSignupRequest;
import com.bootcamp.backend.user.entity.BusinessType;
import com.bootcamp.backend.user.entity.Company;
import com.bootcamp.backend.user.entity.CompanyMember;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.repository.CompanyMemberRepository;
import com.bootcamp.backend.user.repository.CompanyRepository;
import com.bootcamp.backend.user.repository.DriverRepository;
import com.bootcamp.backend.user.repository.UserRepository;
import com.bootcamp.backend.verification.verifier.BusinessVerifier;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * 가입 · 로그인. ver18: 회원 종류 = 역할 플래그 (is_driver · is_requester),
 * 가입 시 약관 · 개인정보 동의 시각 + 문구 버전 저장 (S4, users NOT NULL).
 * 토큰에 users.token_version 을 ver 로 넣음 (S5). 로그인 실패 제한(S1)은 LoginAttemptLimiter. httpOnly 쿠키(C3) 는 P1.
 * 비밀번호 해시 계산 · 비교(느림)는 DB 트랜잭션 밖에서 함 (REPORT 18): 그동안 DB 연결(2개뿐)을 붙잡지 않게.
 * 가입 · 로그인은 트랜잭션 없이 시작해 해시를 먼저 계산하고, DB 작업만 RegistrationTransactions 로 짧게 묶음
 */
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
	private final BusinessVerifier businessVerifier;
	private final LoginAttemptLimiter loginAttemptLimiter;
	private final RegistrationTransactions tx;

	/**
	 * users INSERT(화주) → (같은 번호 회사가 없으면) companies INSERT(화주 사업체) → company_members INSERT(ADMIN + REQUESTER).
	 * 인증 전(NOT_APPROVED) 회사 행은 번호를 점유하지 못함: 그 행에 소속만 붙이고, 사업자 인증을 통과한 사람이 가져감.
	 */
	@Override
	@Transactional(propagation = Propagation.NOT_SUPPORTED)
	public Long signupCompany(CompanySignupRequest req) {
		tx.read(() -> {
			checkEmailNotUsed(req.getEmail()); // 예전과 같은 검사 순서 (아래 쓰기 트랜잭션에서 한 번 더 확인)
			return null;
		});
		String businessNumber = BusinessNumbers.normalize(req.getBusinessNumber());
		if (!BusinessNumbers.isValid(businessNumber)) {
			throw BusinessException.badRequest("사업자등록번호가 올바르지 않습니다. 번호를 다시 확인해 주세요.");
		}
		String passwordHash = passwordEncoder.encode(req.getPassword());
		return tx.write(() -> createCompanyUser(req, businessNumber, passwordHash));
	}

	private Long createCompanyUser(CompanySignupRequest req, String businessNumber, String passwordHash) {
		checkEmailNotUsed(req.getEmail());

		// 잠금으로 읽음: 다른 담당자의 회사 인증이 진행 중이면 끝날 때까지 기다렸다가 APPROVED 를 보고 409
		Company company = companyRepository.findByBusinessNumberForUpdate(businessNumber).orElse(null);
		if (company != null && company.isApproved()) {
			throw BusinessException.conflict("이미 등록된 사업자등록번호입니다.");
		}

		User user = userRepository.save(newUser(req.getEmail(), passwordHash, req.getName(), req.getPhone(),
				false, true));

		if (company == null) {
			company = companyRepository.save(Company.builder()
					.companyName(req.getCompanyName())
					.businessNumber(businessNumber)
					.representativeName(blankToNull(req.getRepresentativeName()))
					.phone(blankToNull(req.getCompanyPhone()))
					.address(blankToNull(req.getAddress()))
					.businessType(guessBusinessType(businessNumber))
					.build());
		}
		// 이미 있던 인증 전 행이면 아무것도 바꾸지 않고 소속만 추가 (가입 요청의 회사명 · 대표자 · 전화 · 주소는 쓰지 않음)

		companyMemberRepository.save(CompanyMember.owner(user, company));
		return user.getUserId();
	}

	/** 개인 화주: 화주 역할만, 회사 소속 없음 */
	@Override
	@Transactional(propagation = Propagation.NOT_SUPPORTED)
	public Long signupPersonal(PersonalSignupRequest req) {
		String passwordHash = passwordEncoder.encode(req.password());
		return tx.write(() -> {
			checkEmailNotUsed(req.email());
			return userRepository.save(newUser(req.email(), passwordHash, req.name(), req.phone(), false, true)).getUserId();
		});
	}

	/** users INSERT(기사 역할) → drivers INSERT */
	@Override
	@Transactional(propagation = Propagation.NOT_SUPPORTED)
	public Long signupDriver(DriverSignupRequest req) {
		String passwordHash = passwordEncoder.encode(req.getPassword());
		return tx.write(() -> createDriverUser(req, passwordHash));
	}

	private Long createDriverUser(DriverSignupRequest req, String passwordHash) {
		checkEmailNotUsed(req.getEmail());

		User user = userRepository.save(newUser(req.getEmail(), passwordHash, req.getName(), req.getPhone(),
				true, false));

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

	/** true 면 새로 로그인할 때 그 계정의 이전 로그인이 모두 풀림 (한 곳에서만 로그인). false 면 여러 기기 동시 로그인 */
	@org.springframework.beans.factory.annotation.Value("${app.auth.single-session:true}")
	private boolean singleSession;

	@Override
	@Transactional(propagation = Propagation.NOT_SUPPORTED)
	public LoginResult login(LoginRequest req) {
		String email = req.getEmail().trim();

		// 계정은 짧은 읽기 트랜잭션으로 읽고, 비밀번호 비교는 트랜잭션이 끝난 뒤에 (REPORT 18)
		User found = tx.read(() -> userRepository.findByEmailIgnoreCase(email).orElse(null));
		// 시도 횟수는 찾은 계정 번호로 셈 (REPORT 21): 대소문자 · 특수 문자 변형으로 같은 계정을 찾아도 한 칸에 모임.
		// 가입 안 된 이메일은 그 이메일로 셈 (계정 존재 여부가 드러나지 않게 같은 규칙)
		String attemptKey = found != null ? LoginAttemptLimiter.accountKey(found.getUserId()) : email;
		// S1: 잠금 중이면 비밀번호가 맞아도 거절 (비밀번호 비교 전에 확인)
		if (loginAttemptLimiter.isLocked(attemptKey)) {
			throw tooManyAttempts();
		}

		User user = found != null && passwordEncoder.matches(req.getPassword(), found.getPasswordHash()) ? found : null;
		if (user == null) {
			// 가입 안 된 이메일도 같은 방식으로 셈 → 5번째 실패부터 잠금 문구
			if (loginAttemptLimiter.recordFailure(attemptKey)) {
				throw tooManyAttempts();
			}
			throw new BusinessException(HttpStatus.UNAUTHORIZED, "이메일 또는 비밀번호가 올바르지 않습니다.");
		}

		if (!user.isActive()) {
			throw BusinessException.forbidden("이용할 수 없는 계정입니다.");
		}
		loginAttemptLimiter.reset(attemptKey);

		int tokenVersion = user.getTokenVersion();
		if (singleSession) {
			// 토큰 버전을 DB 에서 한 번에 올려 이 로그인 전에 받은 토큰을 모두 무효로 함 (다른 컴퓨터의 로그인은 다음 요청에서 401).
			// 새 토큰은 올린 뒤의 버전으로 발급. 동시에 로그인해도 마지막 하나만 유효하도록 엔티티 ++ 대신 DB 갱신을 씀
			int before = tokenVersion;
			tokenVersion = tx.write(() -> {
				userRepository.bumpTokenVersion(user.getUserId());
				return userRepository.findTokenStateByUserId(user.getUserId()).map(UserRepository.TokenState::getTokenVersion)
						.orElse(before + 1);
			});
		}
		String token = jwtProvider.createAccessToken(user.getUserId(), user.getEmail(), user.getUserType(), tokenVersion);
		return new LoginResult(token,
				new LoginResponse(user.getUserId(), user.getEmail(), user.getName(), user.getUserType()));
	}

	@Override
	@Transactional(readOnly = true)
	public boolean existsEmail(String email) {
		return email != null && userRepository.existsByEmailIgnoreCase(email.trim());
	}

	/** 가입 DTO 의 @AssertTrue 로 동의 체크는 이미 확인됨 → 지금 시각 + 현재 문구 버전으로 기록. 해시는 트랜잭션 전에 계산해 받음 */
	private User newUser(String email, String passwordHash, String name, String phone, boolean driver,
			boolean requester) {
		return User.builder()
				.email(email.trim())
				.passwordHash(passwordHash)
				.name(name.trim())
				.phone(blankToNull(phone))
				.driver(driver)
				.requester(requester)
				.agreedAt(LocalDateTime.now())
				.termsVersion(PolicyVersions.TERMS)
				.privacyVersion(PolicyVersions.PRIVACY)
				.build();
	}

	/** registry 에 있으면 그 값, 없으면 사업자번호 구분코드로 추정 (회사 인증 통과 때 registry 값으로 맞춤) */
	private BusinessType guessBusinessType(String businessNumber) {
		return businessVerifier.find(businessNumber)
				.map(b -> BusinessType.valueOf(b.type().name()))
				.orElse(BusinessNumbers.looksLikeCorporation(businessNumber) ? BusinessType.CORPORATION
						: BusinessType.SOLE_PROPRIETOR);
	}

	private static BusinessException tooManyAttempts() {
		return new BusinessException(HttpStatus.TOO_MANY_REQUESTS, "로그인 시도가 너무 많습니다. 15분 후 다시 시도해 주세요.");
	}

	private void checkEmailNotUsed(String email) {
		// 탈퇴 계정 자리(withdrawn-{id}@deleted.invalid)를 미리 차지하면 그 회원이 탈퇴할 때 UNIQUE 에 걸림 (S6)
		if (User.isReservedEmail(email)) {
			throw BusinessException.badRequest("사용할 수 없는 이메일입니다.");
		}
		if (userRepository.existsByEmailIgnoreCase(email.trim())) {
			throw BusinessException.conflict("이미 가입된 이메일입니다.");
		}
	}

	private static String blankToNull(String s) {
		return (s == null || s.isBlank()) ? null : s.trim();
	}
}
