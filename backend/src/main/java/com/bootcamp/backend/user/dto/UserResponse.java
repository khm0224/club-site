package com.bootcamp.backend.user.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

import com.bootcamp.backend.common.entity.VerificationStatus;
import com.bootcamp.backend.file.ProfileImageUrls;
import com.bootcamp.backend.user.entity.Company;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.entity.UserType;
import com.bootcamp.backend.verification.dto.MyVerificationResponse.ScreenStatus;

/** 내 정보 (GET /api/users/me). 역할에 따라 company 또는 driver 중 하나만 채워집니다. */
public record UserResponse(
		Long userId,
		String email,
		String name,
		String phone,
		/** 휴대폰 본인인증 완료 여부 */
		boolean phoneVerified,
		/** 화면용 인증 상태 (GET /api/verifications/me 와 같은 값). APPROVED 가 아니면 인증 안내 배너 */
		ScreenStatus verificationStatus,
		UserType userType,
		LocalDateTime createdAt,
		CompanyInfo company,
		DriverInfo driver) {

	public record CompanyInfo(Long companyId, String companyName, String businessNumber,
			String representativeName, String phone, String address) {
		static CompanyInfo from(Company c) {
			return new CompanyInfo(c.getCompanyId(), c.getCompanyName(), c.getBusinessNumber(),
					c.getRepresentativeName(), c.getPhone(), c.getAddress());
		}
	}

	public record DriverInfo(Long driverId, VerificationStatus verificationStatus, String mainLocation,
			String licenseNumber, LocalDate licenseExpiryDate, boolean drivable, LocalTime preferredStartTime,
			LocalTime preferredEndTime, String profileImageUrl) {
		/** profileImageUrl = 내 프로필 사진 주소 (3차 A1, 없으면 null) */
		static DriverInfo from(Driver d) {
			return new DriverInfo(d.getDriverId(), d.getVerificationStatus(), d.getMainLocation(),
					d.getLicenseNumber(), d.getLicenseExpiryDate(), d.isDrivable(), d.getPreferredStartTime(),
					d.getPreferredEndTime(), ProfileImageUrls.of(d.getProfileImagePath()));
		}
	}

	public static UserResponse of(User u, ScreenStatus verificationStatus, Company company, Driver driver) {
		return new UserResponse(u.getUserId(), u.getEmail(), u.getName(), u.getPhone(), u.isPhoneVerified(),
				verificationStatus, u.getUserType(),
				u.getCreatedAt(),
				company == null ? null : CompanyInfo.from(company),
				driver == null ? null : DriverInfo.from(driver));
	}
}
