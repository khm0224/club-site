package com.bootcamp.backend.user.repository;

import java.util.Optional;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import com.bootcamp.backend.user.entity.CompanyMember;
import com.bootcamp.backend.user.entity.MemberStatus;

public interface CompanyMemberRepository extends JpaRepository<CompanyMember, Long> {

	/** 로그인한 회원의 현재 소속 회사 (1차는 1개) */
	@EntityGraph(attributePaths = "company")
	Optional<CompanyMember> findFirstByUser_UserIdAndStatus(Long userId, MemberStatus status);
}
