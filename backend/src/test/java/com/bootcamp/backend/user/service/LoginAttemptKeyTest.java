package com.bootcamp.backend.user.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.time.LocalDateTime;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.security.JwtProvider;
import com.bootcamp.backend.request.service.RegistrationTransactions;
import com.bootcamp.backend.user.dto.LoginRequest;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.repository.CompanyMemberRepository;
import com.bootcamp.backend.user.repository.CompanyRepository;
import com.bootcamp.backend.user.repository.DriverRepository;
import com.bootcamp.backend.user.repository.UserRepository;
import com.bootcamp.backend.verification.verifier.BusinessVerifier;

/**
 * REPORT 21: 로그인 시도 횟수는 찾은 계정 번호로 셈.
 * DB 의 대소문자 무시 조회(upper)가 서로 다른 글자 두 개를 같은 계정으로 찾아도, 시도 횟수가 따로 세지지 않아야 함.
 * (Java 소문자 키와 SQL upper() 가 다르게 접는 특수 문자 변형을 DB 없이 흉내 냄)
 */
class LoginAttemptKeyTest {

	final UserRepository users = mock(UserRepository.class);
	final PasswordEncoder encoder = mock(PasswordEncoder.class);
	final LoginAttemptLimiter limiter = new LoginAttemptLimiter();
	AuthServiceImpl auth;
	User account;

	@BeforeEach
	void setup() {
		auth = new AuthServiceImpl(users, mock(DriverRepository.class), mock(CompanyRepository.class),
				mock(CompanyMemberRepository.class), encoder, mock(JwtProvider.class), mock(BusinessVerifier.class), limiter,
				new RegistrationTransactions());
		account = User.builder().email("victim@test.com").passwordHash("hash").name("피해자")
				.agreedAt(LocalDateTime.now()).termsVersion("t").privacyVersion("p").build();
		ReflectionTestUtils.setField(account, "userId", 7L);
		// 두 글자 모두 같은 계정으로 찾힘 (DB 가 같게 접는 변형)
		when(users.findByEmailIgnoreCase("victim@test.com")).thenReturn(Optional.of(account));
		when(users.findByEmailIgnoreCase("victim@teſt.com")).thenReturn(Optional.of(account));
		when(encoder.matches(eq("wrong"), anyString())).thenReturn(false);
	}

	private BusinessException fail(String email) {
		var req = new LoginRequest();
		ReflectionTestUtils.setField(req, "email", email);
		ReflectionTestUtils.setField(req, "password", "wrong");
		return assertThrows(BusinessException.class, () -> auth.login(req));
	}

	@Test
	void 같은_계정을_찾는_변형끼리는_시도_횟수를_함께_센다() {
		for (int i = 0; i < 2; i++) {
			assertEquals(HttpStatus.UNAUTHORIZED, fail("victim@test.com").getStatus());
		}
		for (int i = 0; i < 2; i++) {
			assertEquals(HttpStatus.UNAUTHORIZED, fail("victim@teſt.com").getStatus());
		}
		// 5번째 실패에서 잠김 (변형별로 따로 셌다면 각각 2 · 3번이라 아직 안 잠김)
		assertEquals(HttpStatus.TOO_MANY_REQUESTS, fail("victim@test.com").getStatus());
		assertTrue(limiter.isLocked(LoginAttemptLimiter.accountKey(7L)));
		// 잠긴 뒤에는 어느 변형으로도 비밀번호를 비교하지 않고 거절
		clearInvocations(encoder);
		assertEquals(HttpStatus.TOO_MANY_REQUESTS, fail("victim@teſt.com").getStatus());
		verifyNoInteractions(encoder);
	}

	@Test
	void 가입_안_된_이메일은_그_이메일로_센다() {
		when(users.findByEmailIgnoreCase("nobody@test.com")).thenReturn(Optional.empty());
		for (int i = 0; i < 4; i++) {
			assertEquals(HttpStatus.UNAUTHORIZED, fail("nobody@test.com").getStatus());
		}
		assertEquals(HttpStatus.TOO_MANY_REQUESTS, fail("NOBODY@test.com").getStatus());
		assertFalse(limiter.isLocked(LoginAttemptLimiter.accountKey(7L)), "다른 계정에는 영향 없음");
	}
}
