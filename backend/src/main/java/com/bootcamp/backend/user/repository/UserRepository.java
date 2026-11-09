package com.bootcamp.backend.user.repository;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.bootcamp.backend.user.entity.User;

public interface UserRepository extends JpaRepository<User, Long> {

	/** 이메일은 대소문자 무시로 1개 (ux_users_email_lower) → 조회 · 중복 검사도 IgnoreCase */
	Optional<User> findByEmailIgnoreCase(String email);

	boolean existsByEmailIgnoreCase(String email);
}
