package com.bootcamp.backend.user.entity;

import java.time.LocalDateTime;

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

/** 모든 사용자(회사 담당자, 기사, 관리자)의 로그인 계정 - users */
@Entity
@Table(name = "users")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class User extends BaseTimeEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long userId;

	/** 로그인 아이디로 사용 */
	@Column(nullable = false, unique = true)
	private String email;

	/** BCrypt 해시 (평문 저장 금지) */
	@Column(nullable = false)
	private String passwordHash;

	@Column(nullable = false, length = 100)
	private String name;

	@Column(length = 20)
	private String phone;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private UserType userType;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private UserStatus status;

	/** 휴대폰 본인인증 완료 시각. null = 미인증 */
	private LocalDateTime phoneVerifiedAt;

	@Builder
	private User(String email, String passwordHash, String name, String phone, UserType userType) {
		this.email = email;
		this.passwordHash = passwordHash;
		this.name = name;
		this.phone = phone;
		this.userType = userType;
		this.status = UserStatus.ACTIVE;
	}

	public boolean isActive() {
		return status == UserStatus.ACTIVE;
	}

	/** 본인인증 성공: 인증한 번호로 phone 을 바꾸고 시각 기록 */
	public void verifyPhone(String phone) {
		this.phone = phone;
		this.phoneVerifiedAt = LocalDateTime.now();
	}

	public boolean isPhoneVerified() {
		return phoneVerifiedAt != null;
	}

	/** 내 정보 수정: 이메일(로그인 아이디) · 연락처 */
	public void changeContact(String email, String phone) {
		this.email = email;
		this.phone = phone;
	}
}
