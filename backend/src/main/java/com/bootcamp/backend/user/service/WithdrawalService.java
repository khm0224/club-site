package com.bootcamp.backend.user.service;

import java.util.EnumSet;
import java.util.UUID;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.file.ProfileImageService;
import com.bootcamp.backend.user.entity.CompanyMember;
import com.bootcamp.backend.user.entity.MemberStatus;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.repository.CompanyMemberRepository;
import com.bootcamp.backend.user.repository.DriverRepository;
import com.bootcamp.backend.user.repository.UserRepository;
import com.bootcamp.backend.vehicle.entity.VehicleAssignment;
import com.bootcamp.backend.vehicle.repository.VehicleAssignmentRepository;

import lombok.RequiredArgsConstructor;

/**
 * 회원 탈퇴 (S6, 2차_내용 P1-5). 전부 한 트랜잭션 → 중간에 실패하면 아무것도 안 바뀜.
 * 운송 기록(요청 · 배차 · 이력 · 정산)은 지우지 않음. 행은 남고 이름만 "탈퇴한 회원"으로 보임.
 */
@Service
@RequiredArgsConstructor
public class WithdrawalService {

	static final String REQUESTER_BLOCKED = "진행 중인 운송 요청을 먼저 취소하거나 완료해 주세요.";
	static final String DRIVER_BLOCKED = "진행 중인 운송을 먼저 완료해 주세요.";

	private final UserRepository userRepository;
	private final DriverRepository driverRepository;
	private final CompanyMemberRepository companyMemberRepository;
	private final VehicleAssignmentRepository vehicleAssignmentRepository;
	private final OpenWorkService openWorkService;
	private final ProfileImageService profileImageService;
	private final PasswordEncoder passwordEncoder;

	/** 비밀번호가 틀리면 400 (401 이면 화면이 로그인으로 튕김, S3 와 같은 이유) */
	@Transactional
	public void withdraw(Long userId, String password) {
		User user = userRepository.findById(userId)
				.orElseThrow(() -> BusinessException.notFound("회원 정보를 찾을 수 없습니다."));
		if (!passwordEncoder.matches(password, user.getPasswordHash())) {
			throw BusinessException.badRequest("비밀번호가 올바르지 않습니다.");
		}

		// 역할 플래그와 상관없이 실제 기록으로 판단 (역할을 나중에 바꾼 회원도 빠짐없이)
		switch (openWorkService.blocker(userId)) {
		case REQUESTER -> throw BusinessException.badRequest(REQUESTER_BLOCKED);
		case DRIVER -> throw BusinessException.badRequest(DRIVER_BLOCKED);
		case NONE -> {
		}
		}

		// 기사: 배차 안 받게 끄고, 쓰던 회사 차 배정 종료 (검토 중 지원서 철회는 아래 공통 정리)
		driverRepository.findByUser_UserId(userId).ifPresent(d -> {
			d.changeDrivable(false);
			profileImageService.dropFrom(d); // 프로필 사진: 칸을 비우고 DB 저장이 성공한 뒤 파일 삭제 (실패해도 탈퇴는 그대로)
		});
		vehicleAssignmentRepository.findByDriver_User_UserIdAndEndedAtIsNull(userId)
				.forEach(VehicleAssignment::end);

		// 회사 소속: 재직 중 · 승인 대기 모두 LEFT (승인 대기를 남기면 회사가 탈퇴 회원을 승인할 수 있음)
		companyMemberRepository.findByUser_UserIdAndStatusIn(userId, EnumSet.of(MemberStatus.ACTIVE, MemberStatus.PENDING))
				.forEach(CompanyMember::leave);

		// 검토 중 지원서 철회 · 정기 배송(규칙 종료 · 대기 제안 닫기 · 우선 기사 지정 해제)은 영구 정지와 같은 정리 (OpenWorkService)
		openWorkService.closeOpenItems(userId);

		user.withdraw(passwordEncoder.encode(UUID.randomUUID().toString()));
	}
}
