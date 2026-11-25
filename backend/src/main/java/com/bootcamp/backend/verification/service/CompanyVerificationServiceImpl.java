package com.bootcamp.backend.verification.service;

import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.user.entity.Company;
import com.bootcamp.backend.user.entity.CompanyMember;
import com.bootcamp.backend.user.entity.BusinessType;
import com.bootcamp.backend.user.entity.CompanyRole;
import com.bootcamp.backend.user.entity.MemberStatus;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.repository.CompanyMemberRepository;
import com.bootcamp.backend.user.repository.CompanyRepository;
import com.bootcamp.backend.user.repository.UserRepository;
import com.bootcamp.backend.verification.dto.CheckView;
import com.bootcamp.backend.verification.dto.CompanyVerificationRequest;
import com.bootcamp.backend.verification.dto.VerificationResultResponse;
import com.bootcamp.backend.verification.entity.ApplicationStatus;
import com.bootcamp.backend.verification.verifier.BusinessVerifier;
import com.bootcamp.backend.verification.verifier.CheckItem;
import com.bootcamp.backend.verification.verifier.CheckResult;

import lombok.RequiredArgsConstructor;

/** 처리 순서는 로드맵 6단계 1~9번 그대로 */
@Service
@Transactional
@RequiredArgsConstructor
public class CompanyVerificationServiceImpl implements CompanyVerificationService {

	/** 회사 인증 화면에서 BUSINESS 항목 이름 (기사 인증은 "본인 사업자") */
	private static final String BUSINESS_LABEL = "사업자";

	private final CompanyRepository companyRepository;
	private final CompanyMemberRepository companyMemberRepository;
	private final UserRepository userRepository;
	private final BusinessVerifier businessVerifier;
	private final CompanyVerificationLimiter limiter;

	@Override
	public VerificationResultResponse verify(Long userId, CompanyVerificationRequest req) {
		// 0. 실패를 여러 번 했으면 잠금 (REPORT 7). 회사 행을 잠그기 전에 확인
		limiter.checkNotLocked(userId);

		// 1. 내 ACTIVE 소속 회사 id 만 (엔티티를 미리 불러오지 않음)
		Long companyId = companyMemberRepository.findCompanyIds(userId, MemberStatus.ACTIVE).stream()
				.findFirst()
				.orElseThrow(() -> BusinessException.badRequest("개인 화주는 사업자 인증이 필요 없습니다."));

		// 2. 회사 행 잠금 (같은 회사 담당자의 동시 인증 · 인증 중 새 가입을 막음)
		Company company = companyRepository.findByIdForUpdate(companyId)
				.orElseThrow(() -> BusinessException.notFound("회사 정보를 찾을 수 없습니다."));

		// 3. 잠금 뒤 내 소속 다시 확인 (기다리는 동안 다른 담당자가 인증을 끝내 내가 LEFT 가 됐을 수 있음)
		CompanyMember me = companyMemberRepository
				.findFirstByUser_UserIdAndCompany_CompanyIdOrderByCompanyMemberIdDesc(userId, companyId)
				.filter(CompanyMember::isActive)
				.orElseThrow(() -> BusinessException.conflict("다른 계정이 이 회사의 인증을 완료했습니다."));

		// 4. 본인인증
		User user = userRepository.findById(userId)
				.orElseThrow(() -> BusinessException.notFound("회원 정보를 찾을 수 없습니다."));
		if (!user.isPhoneVerified()) {
			throw BusinessException.badRequest("본인인증을 먼저 완료해 주세요.");
		}

		// 5. 이미 승인 (이 검사가 없으면 reject 가 CHECK 위반으로 500)
		if (company.isApproved()) {
			throw BusinessException.conflict("이미 인증이 완료되었습니다.");
		}

		// 6. 입력값 저장 (거절돼도 남아서 다음에 미리 채움)
		company.applyVerificationInput(req.openDate(), req.representativeName());

		// 7. 사업자 진위 (정상 영업 + 대표자명 + 개업일자). 신청자 = 대표자일 필요 없음
		CheckResult business = businessVerifier.verifyAuthenticity(company.getBusinessNumber(),
				company.getRepresentativeName(), company.getOpenDate());
		CheckResult identity = CheckResult.pass(CheckItem.IDENTITY, "확인됨");
		List<CheckView> checks = List.of(CheckView.of(identity), CheckView.of(business, BUSINESS_LABEL));

		if (!business.passed()) {
			// 9. 실패: 상태는 NOT_APPROVED 그대로, 소속은 아무도 안 바뀜
			company.reject(BUSINESS_LABEL + ": " + business.message());
			// 실패 결과 · 문구는 그대로 돌려주고 횟수만 셈 (5번째 실패 다음 시도부터 429)
			limiter.recordFailure(userId);
			return new VerificationResultResponse(null, ApplicationStatus.REJECTED, null, checks);
		}
		limiter.reset(userId);

		// 8. 통과: 회사명을 registry 이름으로, 인증 못 한 다른 담당자는 내보냄 (기사 소속은 그대로)
		var registered = businessVerifier.find(company.getBusinessNumber());
		company.approve(registered.map(b -> b.name()).orElse(company.getCompanyName()),
				registered.map(b -> BusinessType.valueOf(b.type().name())).orElse(null));

		// 화주 담당자 소속 (1차 OWNER · MANAGER = ver18 ADMIN · REQUESTER · DISPATCHER). 기사 소속(DRIVER)은 그대로
		List<CompanyMember> others = companyMemberRepository
				.findDistinctByCompany_CompanyIdAndStatusAndRolesIn(companyId, MemberStatus.ACTIVE,
						List.of(CompanyRole.ADMIN, CompanyRole.REQUESTER, CompanyRole.DISPATCHER))
				.stream()
				.filter(m -> !m.getCompanyMemberId().equals(me.getCompanyMemberId()))
				.toList();
		others.forEach(CompanyMember::leave);
		if (!others.isEmpty()) {
			company.clearContact();
		}

		return new VerificationResultResponse(null, ApplicationStatus.APPROVED, company.getVerifiedAt(), checks);
	}
}
