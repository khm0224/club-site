package com.bootcamp.backend.user.repository;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.entity.UserStatus;

public interface UserRepository extends JpaRepository<User, Long> {

	/** 이메일은 대소문자 무시로 1개 (ux_users_email_lower) → 조회 · 중복 검사도 IgnoreCase */
	Optional<User> findByEmailIgnoreCase(String email);

	boolean existsByEmailIgnoreCase(String email);

	/** JwtAuthFilter 가 요청마다 부름 → 엔티티 대신 필요한 칸만 읽음 (S5). 역할 플래그도 읽어 권한을 토큰이 아닌 DB 값으로 정함 */
	Optional<TokenState> findTokenStateByUserId(Long userId);

	/**
	 * 로그인할 때 토큰 버전을 올림 (한 곳에서만 로그인). 엔티티에서 ++ 하면 동시에 로그인한 두 요청이 같은 값을 읽고 같은 값을 써서
	 * 두 토큰이 다 살아남으므로, DB 가 한 번에 "현재 값 + 1" 로 올리게 함 (행이 잠기므로 두 번째 로그인은 첫째가 끝난 뒤 한 번 더 올림 → 마지막 로그인 하나만 유효)
	 */
	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query("update User u set u.tokenVersion = u.tokenVersion + 1 where u.userId = :userId")
	int bumpTokenVersion(@Param("userId") Long userId);

	interface TokenState {
		int getTokenVersion();

		UserStatus getStatus();

		boolean isPlatformAdmin();

		boolean isDriver();
	}
}
