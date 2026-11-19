package com.bootcamp.backend.user.service;

import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.Set;
import java.util.UUID;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.ShipmentApplication;
import com.bootcamp.backend.assignment.entity.ShipmentApplicationStatus;
import com.bootcamp.backend.assignment.repository.ShipmentApplicationRepository;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.recurring.entity.RecurringOfferStatus;
import com.bootcamp.backend.recurring.entity.RecurringShipment;
import com.bootcamp.backend.recurring.entity.RecurringStatus;
import com.bootcamp.backend.recurring.repository.RecurringShipmentOfferRepository;
import com.bootcamp.backend.recurring.repository.RecurringShipmentRepository;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.request.repository.ShipmentRepository;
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

	/** 화주가 탈퇴할 수 없는 내 요청 상태 (완료 확인 전 DELIVERED 포함) */
	static final Set<ShipmentStatus> REQUESTER_BLOCKING = EnumSet.of(ShipmentStatus.REQUESTED,
			ShipmentStatus.ASSIGNED, ShipmentStatus.PICKED_UP, ShipmentStatus.DELIVERED);

	/**
	 * 기사가 탈퇴할 수 없는 내 배차 상태. ShipmentAssignment.IN_PROGRESS(트럭이 찬 상태)에 DELIVERED 를 더함
	 * → 화주 완료 확인 · 정산이 남은 운송이 있으면 막음
	 */
	static final Set<AssignmentStatus> DRIVER_BLOCKING = EnumSet.of(AssignmentStatus.PENDING,
			AssignmentStatus.ACCEPTED, AssignmentStatus.DEPARTED, AssignmentStatus.PICKED_UP,
			AssignmentStatus.DELIVERED);

	static final String REQUESTER_BLOCKED = "진행 중인 운송 요청을 먼저 취소하거나 완료해 주세요.";
	static final String DRIVER_BLOCKED = "진행 중인 운송을 먼저 완료해 주세요.";

	private final UserRepository userRepository;
	private final DriverRepository driverRepository;
	private final CompanyMemberRepository companyMemberRepository;
	private final VehicleAssignmentRepository vehicleAssignmentRepository;
	private final ShipmentRepository shipmentRepository;
	private final ShipmentAssignmentRepository shipmentAssignmentRepository;
	private final ShipmentApplicationRepository shipmentApplicationRepository;
	private final RecurringShipmentRepository recurringShipmentRepository;
	private final RecurringShipmentOfferRepository recurringShipmentOfferRepository;
	private final PasswordEncoder passwordEncoder;
	private final DriverProfileImageService driverProfileImageService;

	/** 비밀번호가 틀리면 400 (401 이면 화면이 로그인으로 튕김, S3 와 같은 이유) */
	@Transactional
	public void withdraw(Long userId, String password) {
		User user = userRepository.findById(userId)
				.orElseThrow(() -> BusinessException.notFound("회원 정보를 찾을 수 없습니다."));
		if (!passwordEncoder.matches(password, user.getPasswordHash())) {
			throw BusinessException.badRequest("비밀번호가 올바르지 않습니다.");
		}

		// 역할 플래그와 상관없이 실제 기록으로 판단 (역할을 나중에 바꾼 회원도 빠짐없이)
		if (shipmentRepository.existsBySenderUser_UserIdAndStatusIn(userId, REQUESTER_BLOCKING)) {
			throw BusinessException.badRequest(REQUESTER_BLOCKED);
		}
		if (shipmentAssignmentRepository.existsByDriver_User_UserIdAndStatusIn(userId, DRIVER_BLOCKING)) {
			throw BusinessException.badRequest(DRIVER_BLOCKED);
		}

		// 기사: 배차 안 받게 끄고, 쓰던 회사 차 배정 종료, 검토 중 지원서 철회 (제안)
		// 프로필 사진(3차 A1)은 DB 에서 비우고, 탈퇴가 저장된 뒤에 파일 삭제
		driverRepository.findByUser_UserId(userId).ifPresent(d -> {
			d.changeDrivable(false);
			driverProfileImageService.clearOnWithdrawal(d);
		});
		vehicleAssignmentRepository.findByDriver_User_UserIdAndEndedAtIsNull(userId)
				.forEach(VehicleAssignment::end);
		shipmentApplicationRepository.findByDriver_User_UserIdAndStatus(userId, ShipmentApplicationStatus.PENDING)
				.forEach(ShipmentApplication::withdraw);

		// 회사 소속: 재직 중 · 승인 대기 모두 LEFT (승인 대기를 남기면 회사가 탈퇴 회원을 승인할 수 있음)
		companyMemberRepository.findByUser_UserIdAndStatusIn(userId, EnumSet.of(MemberStatus.ACTIVE, MemberStatus.PENDING))
				.forEach(CompanyMember::leave);

		// 정기 배송 (P5): 화주는 내 규칙을 모두 종료(새 요청이 더 만들어지지 않게), 기사는 받은 대기 제안을 닫고(그 요청이 다시 일반 공개됨)
		// 우선 기사로 지정된 규칙에서 빠짐. 탈퇴하면 응답할 수 없는 제안이 요청을 최대 24시간 숨기는 것을 막음
		LocalDateTime now = LocalDateTime.now();
		recurringShipmentRepository.findByCreatedByUser_UserIdAndStatusNot(userId, RecurringStatus.ENDED)
				.forEach(RecurringShipment::end);
		recurringShipmentOfferRepository.findByDriver_User_UserIdAndStatus(userId, RecurringOfferStatus.PENDING)
				.forEach(o -> o.cancel(now));
		recurringShipmentRepository.findByPreferredDriver_User_UserId(userId)
				.forEach(RecurringShipment::clearPreferredDriver);

		user.withdraw(passwordEncoder.encode(UUID.randomUUID().toString()));
	}
}
