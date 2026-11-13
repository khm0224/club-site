package com.bootcamp.backend.user.repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.bootcamp.backend.user.entity.CompanyMember;
import com.bootcamp.backend.user.entity.CompanyRole;
import com.bootcamp.backend.user.entity.MemberStatus;

import jakarta.persistence.LockModeType;

public interface CompanyMemberRepository extends JpaRepository<CompanyMember, Long> {

	/** 로그인한 회원의 현재 소속 회사 (1차는 1개) */
	@EntityGraph(attributePaths = "company")
	Optional<CompanyMember> findFirstByUser_UserIdAndStatus(Long userId, MemberStatus status);

	/**
	 * 소속 회사 id 만 (엔티티를 불러오지 않음).
	 * 회사 인증에서 잠금 전에 소속 엔티티를 불러 두면, 잠금 뒤 다시 조회해도 JPA 가 처음 값을 돌려줘서
	 * 다른 트랜잭션이 바꾼 LEFT 가 안 보이므로 id 만 먼저 가져옴 (6단계 1번)
	 */
	@Query("select m.company.companyId from CompanyMember m where m.user.userId = :userId and m.status = :status")
	List<Long> findCompanyIds(@Param("userId") Long userId, @Param("status") MemberStatus status);

	/** 이 회사에서 내 소속 (가장 최근 것) */
	Optional<CompanyMember> findFirstByUser_UserIdAndCompany_CompanyIdOrderByCompanyMemberIdDesc(Long userId,
			Long companyId);

	/** 내 소속 전부 (이 상태). 차량 명의 판단용 기사 소속 목록 (7단계) */
	@EntityGraph(attributePaths = "company")
	List<CompanyMember> findByUser_UserIdAndStatus(Long userId, MemberStatus status);

	/** 내 소속 중 이 상태들 (탈퇴 S6: 재직 · 승인 대기 소속을 LEFT 로) */
	List<CompanyMember> findByUser_UserIdAndStatusIn(Long userId, Collection<MemberStatus> statuses);

	/** 이 회사에 나 말고 다른 사람의 소속(이 상태)이 있는지 (기사 본인 사업자 중복 검사, 5단계 5번) */
	boolean existsByCompany_CompanyIdAndStatusAndUser_UserIdNot(Long companyId, MemberStatus status, Long userId);

	/** P3-8: 이 회사의 기사(DRIVER 역할) 소속 목록. 최근 신청 순 */
	@Query("""
			select m from CompanyMember m join fetch m.user join m.roles r
			where m.company.companyId = :companyId and m.status = :status and r = :role
			order by m.requestedAt desc, m.companyMemberId desc
			""")
	List<CompanyMember> findByCompanyAndStatusAndRole(@Param("companyId") Long companyId,
			@Param("status") MemberStatus status, @Param("role") CompanyRole role);

	/** P3-8: 승인 · 거절 때 행 잠금 (두 관리자가 동시에 같은 신청을 처리하지 못하게) */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select m from CompanyMember m where m.companyMemberId = :id")
	Optional<CompanyMember> findByIdForUpdate(@Param("id") Long id);

	/** 이 회사의 특정 역할(하나라도 가진) · 상태 소속 목록 (회사 인증 통과 시 인증 못 한 담당자 내보내기) */
	List<CompanyMember> findDistinctByCompany_CompanyIdAndStatusAndRolesIn(Long companyId, MemberStatus status,
			Collection<CompanyRole> roles);
}
