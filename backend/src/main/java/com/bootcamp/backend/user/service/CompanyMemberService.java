package com.bootcamp.backend.user.service;

import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.user.dto.CompanyMemberResponse;
import com.bootcamp.backend.user.entity.CompanyMember;
import com.bootcamp.backend.user.entity.CompanyRole;
import com.bootcamp.backend.user.entity.MemberStatus;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.repository.CompanyMemberRepository;
import com.bootcamp.backend.user.repository.UserRepository;

import lombok.RequiredArgsConstructor;

/**
 * P3-8 운송사 ADMIN 의 소속 기사 승인 · 거절 (수정_단순 4-3).
 * 내 회사 = 내가 재직 중이고 ADMIN 역할인 회사 (인증이 끝난 회사만).
 * 소속 신청(PENDING)이 어떻게 생기는지는 이 단계 범위 밖 (지금은 기사 인증 승인 때 바로 ACTIVE)
 */
@Service
@Transactional
@RequiredArgsConstructor
public class CompanyMemberService {

	private final CompanyMemberRepository companyMemberRepository;
	private final UserRepository userRepository;

	/** 내 회사의 기사 소속 목록. status 를 안 주면 승인 대기(PENDING) */
	@Transactional(readOnly = true)
	public List<CompanyMemberResponse> list(Long userId, String status) {
		CompanyMember me = adminMembership(userId);
		return companyMemberRepository
				.findByCompanyAndStatusAndRole(me.getCompany().getCompanyId(), parseStatus(status), CompanyRole.DRIVER)
				.stream().map(CompanyMemberResponse::from).toList();
	}

	/** 승인: PENDING → ACTIVE + approved_at · joined_at · approved_by_user_id */
	public CompanyMemberResponse approve(Long userId, Long companyMemberId) {
		CompanyMember me = adminMembership(userId);
		CompanyMember target = pendingOfMyCompany(me, companyMemberId);
		User approver = userRepository.getReferenceById(userId);
		target.approve(approver);
		return CompanyMemberResponse.from(target);
	}

	/** 거절: PENDING → REJECTED + 사유 */
	public CompanyMemberResponse reject(Long userId, Long companyMemberId, String reason) {
		CompanyMember me = adminMembership(userId);
		CompanyMember target = pendingOfMyCompany(me, companyMemberId);
		target.reject(reason.trim());
		return CompanyMemberResponse.from(target);
	}

	// ===== 내부 =====

	private CompanyMember adminMembership(Long userId) {
		CompanyMember me = companyMemberRepository.findFirstByUser_UserIdAndStatus(userId, MemberStatus.ACTIVE)
				.filter(m -> m.hasRole(CompanyRole.ADMIN))
				.orElseThrow(() -> BusinessException.forbidden("회사 관리자만 이용할 수 있습니다."));
		if (!me.getCompany().isApproved()) {
			throw BusinessException.forbidden("회사 인증이 끝난 뒤에 이용할 수 있습니다.");
		}
		return me;
	}

	/** 잠그고 가져와서 내 회사의 기사 신청인지 · 아직 대기 중인지 확인. 다른 회사 것은 있는지도 알리지 않게 404 */
	private CompanyMember pendingOfMyCompany(CompanyMember me, Long companyMemberId) {
		CompanyMember target = companyMemberRepository.findByIdForUpdate(companyMemberId)
				.filter(m -> m.getCompany().getCompanyId().equals(me.getCompany().getCompanyId()))
				.filter(m -> m.hasRole(CompanyRole.DRIVER))
				.orElseThrow(() -> BusinessException.notFound("소속 신청을 찾을 수 없습니다."));
		if (!target.isPending()) {
			throw BusinessException.conflict("이미 처리된 신청입니다.");
		}
		return target;
	}

	private MemberStatus parseStatus(String status) {
		if (status == null || status.isBlank()) {
			return MemberStatus.PENDING;
		}
		try {
			return MemberStatus.valueOf(status.trim().toUpperCase());
		} catch (IllegalArgumentException e) {
			throw BusinessException.badRequest("상태 값이 올바르지 않습니다. (PENDING · ACTIVE · REJECTED · LEFT)");
		}
	}
}
