package com.bootcamp.backend.user.repository;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.entity.UserStatus;

public interface UserRepository extends JpaRepository<User, Long> {

	/** 이메일은 대소문자 무시로 1개 (ux_users_email_lower) → 조회 · 중복 검사도 IgnoreCase */
	Optional<User> findByEmailIgnoreCase(String email);

	boolean existsByEmailIgnoreCase(String email);

	/** JwtAuthFilter 가 요청마다 부름 → 엔티티 대신 칸 2개만 읽음 (S5) */
	Optional<TokenState> findTokenStateByUserId(Long userId);

	interface TokenState {
		int getTokenVersion();

		UserStatus getStatus();
	}
}
