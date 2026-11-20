package com.bootcamp.backend.user.entity;

import java.time.LocalDateTime;

import org.hibernate.annotations.ColumnDefault;

import com.bootcamp.backend.common.entity.BaseTimeEntity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * 모든 회원(화주 · 회사 담당자 · 기사 · 관리자)의 로그인 계정 - users (ver18).
 * 회원 종류는 칸 하나(user_type)가 아니라 역할 플래그 3개 (여러 개 가능).
 * 이메일 UNIQUE 는 대소문자 무시 (ux_users_email_lower) → 서버도 IgnoreCase 로 검사.
 */
@Entity
@Table(name = "users")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Slf4j
public class User extends BaseTimeEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long userId;

	/** 로그인 아이디 */
	@Column(nullable = false)
	private String email;

	/** BCrypt 해시 (평문 저장 금지) */
	@Column(nullable = false)
	private String passwordHash;

	@Column(nullable = false, length = 100)
	private String name;

	@Column(length = 20)
	private String phone;

	/** 휴대폰 본인인증 완료 시각. null = 미인증. 번호가 있을 때만 값 가능 (chk_users_phone_verified) */
	private LocalDateTime phoneVerifiedAt;

	/** 기사 역할. 운송 승인 여부(drivers.verification_status)와 별개 */
	@ColumnDefault("false")
	@Column(name = "is_driver", nullable = false)
	private boolean driver;

	/** 화주(운송 요청) 역할 */
	@ColumnDefault("false")
	@Column(name = "is_requester", nullable = false)
	private boolean requester;

	/** 플랫폼 관리자. 서버에서만 부여 */
	@ColumnDefault("false")
	@Column(name = "is_platform_admin", nullable = false)
	private boolean platformAdmin;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private UserStatus status;

	/** 탈퇴 시각 (S6). WITHDRAWN ⇔ 값 있음 (chk_users_withdrawn_at) */
	private LocalDateTime withdrawnAt;

	@Column(nullable = false)
	private LocalDateTime termsAgreedAt;

	@Column(nullable = false, length = 20)
	private String termsVersion;

	@Column(nullable = false)
	private LocalDateTime privacyAgreedAt;

	@Column(nullable = false, length = 20)
	private String privacyVersion;

	/** 토큰 무효화 버전 (S5). 로그아웃 · 비밀번호 변경 · 재설정 · 탈퇴 시 +1 (P1) */
	@ColumnDefault("0")
	@Column(nullable = false)
	private int tokenVersion;

	/**
	 * 가입. 약관 · 개인정보 동의 시각과 그때의 문구 버전은 필수 (S4, NOT NULL + chk_users_agreement_version).
	 * agreedAt = 사용자가 동의 체크를 하고 가입 버튼을 누른 시각.
	 */
	@Builder
	private User(String email, String passwordHash, String name, String phone, boolean driver, boolean requester,
			LocalDateTime agreedAt, String termsVersion, String privacyVersion) {
		this.email = email;
		this.passwordHash = passwordHash;
		this.name = name;
		this.phone = phone;
		this.driver = driver;
		this.requester = requester;
		this.platformAdmin = false;
		this.status = UserStatus.ACTIVE;
		this.termsAgreedAt = agreedAt;
		this.termsVersion = termsVersion;
		this.privacyAgreedAt = agreedAt;
		this.privacyVersion = privacyVersion;
		this.tokenVersion = 0;
	}

	/** S5: 지금까지 발급한 토큰을 모두 무효로 (로그아웃 · 비밀번호 변경 · 재설정 · 탈퇴) */
	public void invalidateTokens() {
		invalidateTokens("LOGOUT");
	}

	private void invalidateTokens(String reason) {
		log.info("Token invalidation requested: userId={}, reason={}, version={} -> {}",
				userId, reason, tokenVersion, tokenVersion + 1);
		this.tokenVersion++;
	}

	/**
	 * 영구 정지 (3차 C1 ④): 상태 SUSPENDED + 지금까지 발급한 토큰 모두 무효 → 로그인 · 모든 요청이 막힘.
	 * 개인정보는 그대로 둠 (탈퇴와 달리 풀 수 있게). 진행 중 운송 확인 · 열린 일 정리는 부르는 쪽(OpenWorkService)이 먼저 함
	 */
	public void ban() {
		this.status = UserStatus.SUSPENDED;
		invalidateTokens("ACCOUNT_BANNED");
	}

	/** 영구 정지 해제: 다시 로그인할 수 있게. 정지 때 올린 토큰 버전은 그대로라 옛 토큰은 되살아나지 않음 */
	public void liftBan() {
		if (status == UserStatus.SUSPENDED) {
			this.status = UserStatus.ACTIVE;
		}
	}

	/** S3 비밀번호 변경 · 재설정: 새 해시 저장 + 모든 기기 토큰 무효 (S5) */
	public void changePassword(String passwordHash) {
		this.passwordHash = passwordHash;
		invalidateTokens("PASSWORD_CHANGED_OR_RESET");
	}

	/**
	 * S6 탈퇴: 상태 · 시각 · 토큰 무효 + 개인정보 익명화를 한 번에.
	 * 하나라도 빠지면 DB 가 거절 (chk_users_withdrawn_at, chk_users_withdrawn_anonymized) → 필드를 따로 바꾸는 메서드는 두지 않음.
	 * randomPasswordHash = 아무도 모르는 값의 해시 (로그인 불가). 원래 이메일이 비므로 같은 이메일로 다시 가입 가능
	 */
	public void withdraw(String randomPasswordHash) {
		this.status = UserStatus.WITHDRAWN;
		this.withdrawnAt = LocalDateTime.now();
		invalidateTokens("ACCOUNT_WITHDRAWN");
		this.email = "withdrawn-" + userId + "@deleted.invalid";
		this.name = "탈퇴한 회원";
		this.phone = null;
		this.phoneVerifiedAt = null;
		this.passwordHash = randomPasswordHash;
	}

	public boolean isActive() {
		return status == UserStatus.ACTIVE;
	}

	/**
	 * 화면 역할 (DB 칸 아님). 역할 플래그에서 계산: 관리자 > 기사 > 화주.
	 * 1차 코드 · JWT · 프론트가 쓰던 userType 자리를 그대로 채우기 위한 값 → 최종 응답 모양은 P1 C4 에서 확정
	 */
	public UserType getUserType() {
		if (platformAdmin) {
			return UserType.ADMIN;
		}
		return driver ? UserType.DRIVER : UserType.COMPANY;
	}

	/** 본인인증 성공: 인증한 번호로 phone 을 바꾸고 시각 기록 */
	public void verifyPhone(String phone) {
		this.phone = phone;
		this.phoneVerifiedAt = LocalDateTime.now();
	}

	public boolean isPhoneVerified() {
		return phoneVerifiedAt != null;
	}

	/**
	 * 내 정보 수정 (4-3): 이름 · 이메일(로그인 아이디) · 연락처.
	 * 번호나 이름이 바뀌면 본인인증 초기화 — 본인인증은 "이 번호의 명의자 이름 = 회원 이름"을 확인한 것이라 둘 중 하나만 달라져도 무효
	 * (번호가 없어지면 chk_users_phone_verified 때문에도 NULL 이어야 함)
	 */
	public void changeProfile(String name, String email, String phone) {
		if (!java.util.Objects.equals(this.phone, phone) || !this.name.equals(name)) {
			this.phoneVerifiedAt = null;
		}
		this.name = name;
		this.email = email;
		this.phone = phone;
	}

	/** 탈퇴 계정용으로 비워 둔 주소 (withdraw 가 withdrawn-{id}@deleted.invalid 를 씀) → 가입 · 수정에서 못 쓰게 */
	public static boolean isReservedEmail(String email) {
		return email != null && email.trim().toLowerCase().endsWith("@deleted.invalid");
	}
}
