package com.bootcamp.backend.verification.service;

import java.util.Arrays;
import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.user.entity.Company;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.entity.MemberStatus;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.entity.UserType;
import com.bootcamp.backend.user.repository.CompanyMemberRepository;
import com.bootcamp.backend.user.repository.DriverRepository;
import com.bootcamp.backend.user.repository.UserRepository;
import com.bootcamp.backend.verification.dto.MyVerificationResponse;
import com.bootcamp.backend.verification.dto.MyVerificationResponse.Approved;
import com.bootcamp.backend.verification.dto.MyVerificationResponse.CompanyPrefill;
import com.bootcamp.backend.verification.dto.MyVerificationResponse.DriverPrefill;
import com.bootcamp.backend.verification.dto.MyVerificationResponse.ScreenStatus;
import com.bootcamp.backend.verification.dto.MyVerificationResponse.WorkTypeView;
import com.bootcamp.backend.verification.entity.ApplicationStatus;
import com.bootcamp.backend.verification.entity.DriverApplication;
import com.bootcamp.backend.verification.repository.DriverApplicationRepository;
import com.bootcamp.backend.verification.rule.WorkType;
import com.bootcamp.backend.verification.verifier.CheckItem;

import lombok.RequiredArgsConstructor;

@Service
@Transactional(readOnly = true)
@RequiredArgsConstructor
public class MyVerificationServiceImpl implements MyVerificationService {

	private static final List<WorkTypeView> WORK_TYPES = Arrays.stream(WorkType.values()).map(WorkTypeView::of).toList();

	private final UserRepository userRepository;
	private final DriverRepository driverRepository;
	private final CompanyMemberRepository companyMemberRepository;
	private final DriverApplicationRepository driverApplicationRepository;

	@Override
	public MyVerificationResponse getMine(Long userId) {
		User user = userRepository.findById(userId)
				.orElseThrow(() -> BusinessException.notFound("회원 정보를 찾을 수 없습니다."));
		if (user.getUserType() == UserType.DRIVER) {
			return forDriver(user);
		}
		return companyMemberRepository.findFirstByUser_UserIdAndStatus(userId, MemberStatus.ACTIVE)
				.map(m -> forCompany(user, m.getCompany()))
				.orElseGet(() -> forPersonal(user));
	}

	private MyVerificationResponse forDriver(User user) {
		Driver driver = driverRepository.findByUser_UserId(user.getUserId())
				.orElseThrow(() -> BusinessException.notFound("기사 정보를 찾을 수 없습니다."));
		DriverApplication last = driverApplicationRepository
				.findFirstByDriver_DriverIdOrderByApplicationIdDesc(driver.getDriverId()).orElse(null);

		ScreenStatus status = switch (driver.getVerificationStatus()) {
			case APPROVED -> ScreenStatus.APPROVED;
			case SUSPENDED -> ScreenStatus.SUSPENDED;
			case NOT_APPROVED -> last != null && last.getStatus() == ApplicationStatus.REJECTED ? ScreenStatus.REJECTED
					: ScreenStatus.NOT_SUBMITTED;
		};
		String rejectionReason = status == ScreenStatus.REJECTED ? last.getRejectionReason() : null;

		Approved approved = null;
		if (status == ScreenStatus.APPROVED) {
			approved = driverApplicationRepository
					.findFirstByDriver_DriverIdAndStatusOrderByApplicationIdDesc(driver.getDriverId(),
							ApplicationStatus.APPROVED)
					.map(a -> new Approved(workTypeOf(a),
							a.getCompanyMember() == null ? null : a.getCompanyMember().getCompany().getCompanyName(),
							a.getIndependentBusinessCompany() == null ? null
									: a.getIndependentBusinessCompany().getCompanyName()))
					.orElse(null);
		}

		DriverPrefill prefill = last == null
				? new DriverPrefill(null, user.getPhone(), driver.getLicenseNumber(), driver.getLicenseExpiryDate(),
						driver.getFreightCertificateNumber(), null, null)
				: new DriverPrefill(workTypeOf(last), user.getPhone(), last.getLicenseNumber(),
						last.getLicenseExpiryDate(), last.getFreightCertificateNumber(), last.getBusinessNumberInput(),
						last.getCarrierBusinessNumberInput());

		return new MyVerificationResponse(user.isPhoneVerified(), status, rejectionReason, driver.getVerifiedAt(),
				approved, WORK_TYPES, null, prefill);
	}

	private MyVerificationResponse forCompany(User user, Company company) {
		ScreenStatus status = company.isApproved() ? ScreenStatus.APPROVED
				: company.getVerificationRejectionReason() != null ? ScreenStatus.REJECTED : ScreenStatus.NOT_SUBMITTED;
		CompanyPrefill prefill = new CompanyPrefill(user.getPhone(), company.getBusinessNumber(),
				company.getRepresentativeName(), company.getOpenDate());
		return new MyVerificationResponse(user.isPhoneVerified(), status, company.getVerificationRejectionReason(),
				company.getVerifiedAt(), null, null, List.of(CheckItem.IDENTITY, CheckItem.BUSINESS), prefill);
	}

	/** 개인 화주는 본인인증 = 승인 */
	private MyVerificationResponse forPersonal(User user) {
		ScreenStatus status = user.isPhoneVerified() ? ScreenStatus.APPROVED : ScreenStatus.NOT_SUBMITTED;
		return new MyVerificationResponse(user.isPhoneVerified(), status, null, user.getPhoneVerifiedAt(), null, null,
				List.of(CheckItem.IDENTITY), null);
	}

	private static WorkType workTypeOf(DriverApplication a) {
		try {
			return WorkType.resolve(a.getRequestedType(), a.getRequestedAffiliationType());
		} catch (BusinessException e) {
			return null;
		}
	}
}
