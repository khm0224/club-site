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

/**
 * 모든 회원(화주 · 회사 담당자 · 기사 · 관리자)의 로그인 계정 - users (ver18).
 * 회원 종류는 칸 하나(user_type)가 아니라 역할 플래그 3개 (여러 개 가능).
 * 이메일 UNIQUE 는 대소문자 무시 (ux_users_email_lower) → 서버도 IgnoreCase 로 검사.
 */
@Entity
@Table(name = "users")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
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
		this.tokenVersion++;
	}

	/** S3 비밀번호 변경 · 재설정: 새 해시 저장 + 모든 기기 토큰 무효 (S5) */
	public void changePassword(String passwordHash) {
		this.passwordHash = passwordHash;
		invalidateTokens();
	}

	/**
	 * S6 탈퇴: 상태 · 시각 · 토큰 무효 + 개인정보 익명화를 한 번에.
	 * 하나라도 빠지면 DB 가 거절 (chk_users_withdrawn_at, chk_users_withdrawn_anonymized) → 필드를 따로 바꾸는 메서드는 두지 않음.
	 * randomPasswordHash = 아무도 모르는 값의 해시 (로그인 불가). 원래 이메일이 비므로 같은 이메일로 다시 가입 가능
	 */
	public void withdraw(String randomPasswordHash) {
		this.status = UserStatus.WITHDRAWN;
		this.withdrawnAt = LocalDateTime.now();
		invalidateTokens();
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

	/** 내 정보 수정: 이메일(로그인 아이디) · 연락처. 번호가 바뀌면 본인인증 초기화 (4-3, chk_users_phone_verified) */
	public void changeContact(String email, String phone) {
		this.email = email;
		if (!java.util.Objects.equals(this.phone, phone)) {
			this.phoneVerifiedAt = null;
		}
		this.phone = phone;
	}
}
