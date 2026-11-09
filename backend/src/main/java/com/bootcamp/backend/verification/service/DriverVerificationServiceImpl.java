package com.bootcamp.backend.verification.service;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.common.entity.VerificationStatus;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.util.BusinessNumbers;
import com.bootcamp.backend.user.entity.BusinessType;
import com.bootcamp.backend.user.entity.Company;
import com.bootcamp.backend.user.entity.CompanyMember;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.entity.MemberStatus;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.repository.CompanyMemberRepository;
import com.bootcamp.backend.user.repository.CompanyRepository;
import com.bootcamp.backend.user.repository.DriverRepository;
import com.bootcamp.backend.verification.dto.CheckView;
import com.bootcamp.backend.verification.dto.DriverVerificationRequest;
import com.bootcamp.backend.verification.dto.VerificationResultResponse;
import com.bootcamp.backend.verification.entity.ApplicationStatus;
import com.bootcamp.backend.verification.entity.DriverApplication;
import com.bootcamp.backend.verification.registry.RegistryData.Business;
import com.bootcamp.backend.verification.repository.DriverApplicationRepository;
import com.bootcamp.backend.verification.rule.WorkType;
import com.bootcamp.backend.verification.verifier.BusinessVerifier;
import com.bootcamp.backend.verification.verifier.CarrierVerifier;
import com.bootcamp.backend.verification.verifier.CheckItem;
import com.bootcamp.backend.verification.verifier.CheckResult;
import com.bootcamp.backend.verification.verifier.FreightCertVerifier;
import com.bootcamp.backend.verification.verifier.LicenseVerifier;

import lombok.RequiredArgsConstructor;

/** 처리 순서는 로드맵 5단계 1~7번 그대로 (한 트랜잭션) */
@Service
@Transactional
@RequiredArgsConstructor
public class DriverVerificationServiceImpl implements DriverVerificationService {

	private final DriverRepository driverRepository;
	private final CompanyRepository companyRepository;
	private final CompanyMemberRepository companyMemberRepository;
	private final DriverApplicationRepository driverApplicationRepository;
	private final LicenseVerifier licenseVerifier;
	private final FreightCertVerifier freightCertVerifier;
	private final BusinessVerifier businessVerifier;
	private final CarrierVerifier carrierVerifier;

	@Override
	public VerificationResultResponse apply(Long userId, DriverVerificationRequest req) {
		// 1. 기사 행 잠금 (같은 기사의 중복 클릭은 여기서 순서대로)
		Driver driver = driverRepository.findByUserIdForUpdate(userId)
				.orElseThrow(() -> BusinessException.notFound("기사 정보를 찾을 수 없습니다."));
		User user = driver.getUser();

		// 2. 본인인증 · 이미 승인
		if (!user.isPhoneVerified()) {
			throw BusinessException.badRequest("본인인증을 먼저 완료해 주세요.");
		}
		if (driver.isApproved()) {
			throw BusinessException.conflict("이미 인증이 완료되었습니다.");
		}

		// 3. 일하는 방식 조합 (DB CHECK 와 같은 규칙 → 저장 전에 400)
		WorkType workType = WorkType.resolve(req.requestedType(), req.affiliationType());

		// 4. 방식별 필수값
		String businessNumber = BusinessNumbers.normalize(blankToNull(req.businessNumber()));
		String carrierNumber = BusinessNumbers.normalize(blankToNull(req.carrierBusinessNumber()));
		if (workType.needsBusiness() && businessNumber == null) {
			throw BusinessException.badRequest(workType == WorkType.JIIP ? "지입 기사는 본인 사업자번호가 필요합니다."
					: "본인 사업자번호를 입력해 주세요.");
		}
		if (workType.needsCarrier() && carrierNumber == null) {
			throw BusinessException.badRequest("소속 운송사 사업자번호를 입력해 주세요.");
		}
		if (!workType.needsBusiness()) {
			businessNumber = null; // 직영이 보낸 값은 쓰지 않음
		}
		if (!workType.needsCarrier()) {
			carrierNumber = null; // 개인이 보낸 값은 쓰지 않음
		}
		if (businessNumber != null && businessNumber.equals(carrierNumber)) {
			throw BusinessException.badRequest("본인 사업자번호와 소속 운송사 번호가 같습니다.");
		}

		// 5. 필요한 검증기만 차례로
		String realName = user.getName();
		List<CheckResult> results = new ArrayList<>();
		results.add(CheckResult.pass(CheckItem.IDENTITY, "확인됨"));
		results.add(checkLicense(driver, req, realName));
		results.add(checkFreightCert(driver, req, realName));
		if (businessNumber != null) {
			results.add(checkOwnBusiness(driver, userId, businessNumber, realName));
		}
		if (carrierNumber != null) {
			results.add(carrierVerifier.verify(carrierNumber, workType.getAffiliationType(), realName));
		}
		List<CheckView> checks = results.stream().map(CheckView::of).toList();

		DriverApplication.Input input = new DriverApplication.Input(workType.getRequestedType(),
				workType.getAffiliationType(), driver.getMainLocation(), req.licenseNumber().trim(),
				req.licenseExpiryDate(), req.freightCertificateNumber().trim(), businessNumber, carrierNumber);

		boolean allPassed = results.stream().allMatch(CheckResult::passed);
		if (!allPassed) {
			// 7. 거절: 신청서만 남김 (연결 없음). 다시 들어오면 이 입력값으로 미리 채움
			String reason = results.stream().filter(r -> !r.passed()).map(CheckResult::reason)
					.collect(Collectors.joining(" / "));
			DriverApplication saved = driverApplicationRepository.save(DriverApplication.rejected(driver, input, reason));
			return new VerificationResultResponse(saved.getApplicationId(), ApplicationStatus.REJECTED, null, checks);
		}

		// 6. 승인: 신청서 저장보다 먼저 회사 행 · 소속 · 기사 승인 (IDENTITY 라 save = 바로 INSERT → CHECK 순서)
		Company ownBusiness = businessNumber == null ? null : findOrCreateVerifiedCompany(businessNumber);
		CompanyMember membership = null;
		if (carrierNumber != null) {
			Company carrier = findOrCreateVerifiedCompany(carrierNumber);
			membership = companyMemberRepository
					.save(CompanyMember.driverAffiliation(user, carrier, workType.getAffiliationType()));
		}
		driver.approve(input.licenseNumber(), input.licenseExpiryDate(), input.freightCertificateNumber(), ownBusiness);

		// 7. 승인 신청서 (연결 칸까지 다 채운 상태로 한 번에)
		DriverApplication saved = driverApplicationRepository
				.save(DriverApplication.approved(driver, input, ownBusiness, membership));
		return new VerificationResultResponse(saved.getApplicationId(), ApplicationStatus.APPROVED,
				driver.getVerifiedAt(), checks);
	}

	/** 면허: 기관 확인 + 다른 승인 기사가 쓰는 번호가 아님 */
	private CheckResult checkLicense(Driver driver, DriverVerificationRequest req, String realName) {
		CheckResult r = licenseVerifier.verify(req.licenseNumber(), req.licenseExpiryDate(), realName, LocalDate.now());
		if (r.passed() && driverRepository.existsByLicenseNumberAndVerificationStatusAndDriverIdNot(
				req.licenseNumber().trim(), VerificationStatus.APPROVED, driver.getDriverId())) {
			return CheckResult.fail(CheckItem.LICENSE, "다른 계정에서 이미 인증된 면허번호입니다.");
		}
		return r;
	}

	/** 화물 자격: 기관 확인 + 다른 승인 기사가 쓰는 번호가 아님 */
	private CheckResult checkFreightCert(Driver driver, DriverVerificationRequest req, String realName) {
		CheckResult r = freightCertVerifier.verify(req.freightCertificateNumber(), realName);
		if (r.passed() && driverRepository.existsByFreightCertificateNumberAndVerificationStatusAndDriverIdNot(
				req.freightCertificateNumber().trim(), VerificationStatus.APPROVED, driver.getDriverId())) {
			return CheckResult.fail(CheckItem.FREIGHT_CERT, "다른 계정에서 이미 인증된 자격번호입니다.");
		}
		return r;
	}

	/**
	 * 본인 사업자: 기관 확인(정상 · 대표자 = 본인) + 다른 계정이 쓰는 번호가 아님.
	 * 인증 전(NOT_APPROVED) 회사 행의 소속은 따지지 않음 — 남이 잘못 가입해 둔 화주 행 때문에 진짜 사업자가 막히지 않게 (5단계 5번)
	 */
	private CheckResult checkOwnBusiness(Driver driver, Long userId, String businessNumber, String realName) {
		CheckResult r = businessVerifier.verifyOwner(businessNumber, realName);
		if (!r.passed()) {
			return r;
		}
		Company existing = companyRepository.findByBusinessNumber(businessNumber).orElse(null);
		if (existing == null) {
			return r;
		}
		boolean otherDriverUses = driverRepository.existsByIndependentBusinessCompany_CompanyIdAndDriverIdNot(
				existing.getCompanyId(), driver.getDriverId());
		boolean otherMemberOfApproved = existing.isApproved() && companyMemberRepository
				.existsByCompany_CompanyIdAndStatusAndUser_UserIdNot(existing.getCompanyId(), MemberStatus.ACTIVE, userId);
		if (otherDriverUses || otherMemberOfApproved) {
			return CheckResult.fail(CheckItem.BUSINESS, "다른 계정에서 이미 사용 중인 사업자번호입니다.");
		}
		return r;
	}

	/**
	 * 회사 행이 있으면 그대로 사용 (인증 상태 · 대표자 등은 바꾸지 않고, 운송 사업체 표시 is_carrier 만 켬),
	 * 없으면 registry 값으로 APPROVED 행 생성. 다른 기사와 동시에 만들면 UNIQUE 위반 → 409 (GlobalExceptionHandler)
	 */
	private Company findOrCreateVerifiedCompany(String businessNumber) {
		Company company = companyRepository.findByBusinessNumber(businessNumber).orElseGet(() -> {
			Business b = businessVerifier.find(businessNumber)
					.orElseThrow(() -> new IllegalStateException("검증을 통과한 사업자가 registry 에 없음: " + businessNumber));
			return companyRepository.save(Company.ofVerifiedCarrier(b.name(), businessNumber, b.owner(), b.openDate(),
					BusinessType.valueOf(b.type().name())));
		});
		company.markCarrier();
		return company;
	}

	private static String blankToNull(String s) {
		return (s == null || s.isBlank()) ? null : s.trim();
	}
}
